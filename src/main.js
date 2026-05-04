    import { AtmosPadCloudSync } from "./cloud/cloud-sync.js";

    const SWIPE_TOTAL_DISTANCE = 46;
    const SWIPE_MIN_HORIZONTAL = 10;
    const SWIPE_COOLDOWN_MS = 180;
    const TAP_DISTANCE = 14;
    const LONG_PRESS_MS = 650;
    const BOUNCE_VARIATION = "variation";
    const DB_NAME = "continuous-pad-library";
    const DB_VERSION = 3;
    const PAD_STORE = "pads";
    const SETTINGS_STORE = "settings";
    const APP_INFO_URL = "./assets/data/app-info.json";
    const CLOUD_CONFIG_URL = "./assets/data/cloud-config.json";
    const AUDIO_EXTENSIONS = new Set(["mp3", "wav", "ogg", "m4a", "aac", "flac", "webm"]);

    const DEFAULT_APP_INFO = {
      name: "AtmosPad",
      creator: "Rafael Bruno",
      creatorUrl: "",
      version: "0.5.0",
      updatedAt: "2026-05-03",
      githubUrl: ""
    };

    const DEFAULT_GLOBAL_CONFIG = {
      notation: "sharp",
      volume: 1,
      showVolumeControl: true,
      showProgressControl: false,
      keepScreenAwake: true,
      animateActivePad: false,
      swipeVariation: true
    };

    const DEFAULT_PAD_CONFIG = {
      stopOnThemeChange: true,
      resetVariationOnLeave: false,
      loopFadeSeconds: 0,
      noteSwitchFadeSeconds: 0
    };

    const notes = [
      { id: "A", sharp: "A", flat: "A" },
      { id: "A#", sharp: "A♯", flat: "B♭" },
      { id: "B", sharp: "B", flat: "B" },
      { id: "C", sharp: "C", flat: "C" },
      { id: "C#", sharp: "C♯", flat: "D♭" },
      { id: "D", sharp: "D", flat: "D" },
      { id: "D#", sharp: "D♯", flat: "E♭" },
      { id: "E", sharp: "E", flat: "E" },
      { id: "F", sharp: "F", flat: "F" },
      { id: "F#", sharp: "F♯", flat: "G♭" },
      { id: "G", sharp: "G", flat: "G" },
      { id: "G#", sharp: "G♯", flat: "A♭" }
    ];

    const NOTE_ALIASES = new Map([
      ["a", "A"], ["la", "A"], ["lá", "A"],
      ["a#", "A#"], ["a♯", "A#"], ["la#", "A#"], ["lá#", "A#"], ["la♯", "A#"], ["lá♯", "A#"], ["bb", "A#"], ["b♭", "A#"], ["sib", "A#"], ["si♭", "A#"],
      ["b", "B"], ["si", "B"],
      ["c", "C"], ["do", "C"], ["dó", "C"],
      ["c#", "C#"], ["c♯", "C#"], ["do#", "C#"], ["dó#", "C#"], ["do♯", "C#"], ["dó♯", "C#"], ["db", "C#"], ["d♭", "C#"], ["reb", "C#"], ["réb", "C#"], ["re♭", "C#"], ["ré♭", "C#"],
      ["d", "D"], ["re", "D"], ["ré", "D"],
      ["d#", "D#"], ["d♯", "D#"], ["re#", "D#"], ["ré#", "D#"], ["re♯", "D#"], ["ré♯", "D#"], ["eb", "D#"], ["e♭", "D#"], ["mib", "D#"], ["mi♭", "D#"],
      ["e", "E"], ["mi", "E"],
      ["f", "F"], ["fa", "F"], ["fá", "F"],
      ["f#", "F#"], ["f♯", "F#"], ["fa#", "F#"], ["fá#", "F#"], ["fa♯", "F#"], ["fá♯", "F#"], ["gb", "F#"], ["g♭", "F#"], ["solb", "F#"], ["sol♭", "F#"],
      ["g", "G"], ["sol", "G"],
      ["g#", "G#"], ["g♯", "G#"], ["sol#", "G#"], ["sol♯", "G#"], ["ab", "G#"], ["a♭", "G#"], ["lab", "G#"], ["lá♭", "G#"], ["la♭", "G#"]
    ]);

    const state = {
      notation: DEFAULT_GLOBAL_CONFIG.notation,
      activePadId: null,
      stopOnThemeChange: DEFAULT_PAD_CONFIG.stopOnThemeChange,
      resetVariationOnLeave: DEFAULT_PAD_CONFIG.resetVariationOnLeave,
      loopFadeSeconds: DEFAULT_PAD_CONFIG.loopFadeSeconds,
      noteSwitchFadeSeconds: DEFAULT_PAD_CONFIG.noteSwitchFadeSeconds,
      volume: DEFAULT_GLOBAL_CONFIG.volume,
      showVolumeControl: DEFAULT_GLOBAL_CONFIG.showVolumeControl,
      showProgressControl: DEFAULT_GLOBAL_CONFIG.showProgressControl,
      keepScreenAwake: DEFAULT_GLOBAL_CONFIG.keepScreenAwake,
      animateActivePad: DEFAULT_GLOBAL_CONFIG.animateActivePad,
      swipeVariation: DEFAULT_GLOBAL_CONFIG.swipeVariation,
      selectedNoteId: null,
      playingNoteId: null,
      variationByNote: Object.fromEntries(notes.map(note => [note.id, 0])),
      pads: [],
      gestures: new Map(),
      lastSwipeAt: 0
    };

    const dom = {};
    const noteRefs = new Map();

    let db = null;
    let wakeLock = null;
    let wakeLockRetryTimer = 0;
    let renderFrame = 0;
    let bounceType = null;
    let bouncePulse = 0;
    let bounceTimer = 0;
    let progressTimer = 0;
    let globalSaveTimer = 0;
    const padStateSaveTimers = new Map();
    let zipLoadPromise = null;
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
    let cloudImportOpen = false;
    let pendingDeletePadId = null;
    let isSeekingProgress = false;

    const audioEngine = {
      current: null,
      noteSwitchFade: null,

      async play(noteId, variationIndex) {
        const audioFile = getAudioFile(noteId, variationIndex);
        if (!audioFile?.blob) return false;

        const noteSwitchFadeSeconds = this.normalizeFade(state.noteSwitchFadeSeconds);
        const shouldFade = noteSwitchFadeSeconds > 0
          && this.current
          && !this.current.paused
          && !this.current.stopping
          && this.current.noteId !== noteId;

        let fadeOutAudio = null;
        let fadeOutUrl = null;

        if (shouldFade) {
          this.clearNoteSwitchFade();
          const old = this.current;
          this.clearLoopTimer();
          this.clearFadeTimer();

          if (old.nextAudio) {
            old.nextAudio.pause();
            old.nextAudio.src = "";
            old.nextAudio = null;
          }

          old.isCrossfading = false;
          fadeOutAudio = old.activeAudio;
          fadeOutUrl = old.url;
          old.stopping = true;
          this.current = null;
          stopProgressTimer();
        } else {
          this.stopAll();
        }

        const url = URL.createObjectURL(audioFile.blob);
        const fadeSeconds = this.normalizeFade(state.loopFadeSeconds);
        const token = Symbol("audio-loop");
        const primary = this.createAudio(url, shouldFade ? 0 : state.volume);

        this.current = {
          token,
          noteId,
          variationIndex,
          url,
          activeAudio: primary,
          nextAudio: null,
          loopTimer: 0,
          fadeTimer: 0,
          fadeSeconds,
          isCrossfading: false,
          paused: false,
          stopping: false
        };

        try {
          primary.loop = fadeSeconds <= 0;
          await primary.play();

          if (fadeSeconds > 0) {
            this.scheduleLoop();
          }

          if (shouldFade) {
            this.startNoteSwitchFade(fadeOutAudio, fadeOutUrl, noteSwitchFadeSeconds, token);
          }

          startProgressTimer();
          return true;
        } catch {
          URL.revokeObjectURL(url);
          if (fadeOutAudio) {
            fadeOutAudio.pause();
            fadeOutAudio.src = "";
            URL.revokeObjectURL(fadeOutUrl);
          }
          this.current = null;
          setStatus("O navegador bloqueou o áudio. Toque novamente no pad.");
          return false;
        }
      },

      createAudio(url, volume) {
        const audio = new Audio(url);
        audio.preload = "auto";
        audio.loop = false;
        audio.volume = clamp(Number(volume) || 0, 0, 1);
        return audio;
      },

      normalizeFade(value) {
        return clamp(Number(value) || 0, 0, 30);
      },

      setVolume(volume) {
        state.volume = clamp(Number(volume) || 0, 0, 1);

        const current = this.current;
        if (!current || current.isCrossfading || this.noteSwitchFade) return;

        current.activeAudio.volume = state.volume;
      },

      setLoopFade(seconds) {
        state.loopFadeSeconds = this.normalizeFade(seconds);

        const current = this.current;
        if (!current) return;

        current.fadeSeconds = state.loopFadeSeconds;
        this.clearLoopTimer();
        this.clearFadeTimer();

        if (current.nextAudio) {
          current.nextAudio.pause();
          current.nextAudio.src = "";
          current.nextAudio = null;
        }

        current.isCrossfading = false;
        current.activeAudio.loop = current.fadeSeconds <= 0;
        if (!this.noteSwitchFade) {
          current.activeAudio.volume = state.volume;
        }

        if (!current.paused && current.fadeSeconds > 0) {
          this.scheduleLoop();
        }
      },

      scheduleLoop() {
        const current = this.current;
        if (!current || current.stopping || current.paused || current.isCrossfading || current.fadeSeconds <= 0) return;

        this.clearLoopTimer();

        const audio = current.activeAudio;

        const schedule = () => {
          if (!this.current || this.current.token !== current.token) return;

          const duration = audio.duration;

          if (!Number.isFinite(duration) || duration <= 0) {
            current.loopTimer = window.setTimeout(() => this.scheduleLoop(), 500);
            return;
          }

          const fadeSeconds = Math.min(current.fadeSeconds, Math.max(0.25, duration / 2));
          const secondsUntilFade = duration - audio.currentTime - fadeSeconds;
          const delayMs = Math.max(0, (secondsUntilFade * 1000) - 80);

          current.loopTimer = window.setTimeout(() => this.startCrossfade(current.token, fadeSeconds), delayMs);
        };

        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          schedule();
        } else {
          audio.addEventListener("loadedmetadata", schedule, { once: true });
          current.loopTimer = window.setTimeout(schedule, 700);
        }
      },

      async startCrossfade(token, fadeSeconds) {
        const current = this.current;
        if (!current || current.token !== token || current.stopping || current.paused || current.isCrossfading) return;

        current.isCrossfading = true;
        this.clearLoopTimer();

        const fromAudio = current.activeAudio;
        const toAudio = this.createAudio(current.url, 0);
        toAudio.currentTime = 0;
        current.nextAudio = toAudio;

        try {
          await toAudio.play();
        } catch {
          current.isCrossfading = false;
          current.nextAudio = null;
          fromAudio.loop = true;
          fromAudio.volume = state.volume;
          return;
        }

        const start = performance.now();
        const durationMs = fadeSeconds * 1000;
        const tickMs = 50;

        current.fadeTimer = window.setInterval(() => {
          const active = this.current;
          if (!active || active.token !== token || active.stopping || active.paused) return;

          const progress = clamp((performance.now() - start) / durationMs, 0, 1);
          const master = state.volume;

          fromAudio.volume = (1 - progress) * master;
          toAudio.volume = progress * master;

          if (progress < 1) return;

          this.clearFadeTimer();
          fromAudio.pause();
          fromAudio.src = "";

          active.activeAudio = toAudio;
          active.nextAudio = null;
          active.isCrossfading = false;
          active.activeAudio.volume = master;
          active.activeAudio.loop = active.fadeSeconds <= 0;

          if (active.fadeSeconds > 0) {
            this.scheduleLoop();
          }
        }, tickMs);
      },

      pause() {
        const current = this.current;
        if (!current || current.paused) return;

        current.paused = true;
        this.clearLoopTimer();
        this.clearFadeTimer();
        stopProgressTimer();

        const nsf = this.noteSwitchFade;
        if (nsf) {
          this.clearNoteSwitchFade();
          nsf.fromAudio.pause();
          nsf.fromAudio.src = "";
          URL.revokeObjectURL(nsf.fromUrl);
        }

        if (current.nextAudio) {
          current.nextAudio.pause();
          current.nextAudio.src = "";
          current.nextAudio = null;
        }

        current.isCrossfading = false;
        current.activeAudio.volume = state.volume;
        current.activeAudio.pause();
        updateProgressUI();
      },

      async resume() {
        const current = this.current;
        if (!current || !current.paused) return false;

        current.paused = false;
        current.activeAudio.loop = current.fadeSeconds <= 0;
        current.activeAudio.volume = state.volume;

        try {
          await current.activeAudio.play();

          if (current.fadeSeconds > 0) {
            this.scheduleLoop();
          }

          startProgressTimer();
          return true;
        } catch {
          setStatus("O navegador bloqueou o áudio. Toque novamente no pad.");
          return false;
        }
      },

      seekByRatio(ratio) {
        const current = this.current;
        if (!current?.activeAudio) return;

        const audio = current.activeAudio;
        if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;

        this.clearLoopTimer();
        this.clearFadeTimer();

        const nsf = this.noteSwitchFade;
        if (nsf) {
          this.clearNoteSwitchFade();
          nsf.fromAudio.pause();
          nsf.fromAudio.src = "";
          URL.revokeObjectURL(nsf.fromUrl);
          audio.volume = state.volume;
        }

        if (current.nextAudio) {
          current.nextAudio.pause();
          current.nextAudio.src = "";
          current.nextAudio = null;
        }

        current.isCrossfading = false;
        audio.loop = current.fadeSeconds <= 0;
        audio.volume = state.volume;
        audio.currentTime = clamp(audio.duration * ratio, 0, Math.max(0, audio.duration - 0.05));

        if (!current.paused && current.fadeSeconds > 0) {
          this.scheduleLoop();
        }

        updateProgressUI();
      },

      stop(noteId = null) {
        if (!this.current) return;
        if (noteId && this.current.noteId !== noteId) return;
        this.stopAll();
      },

      stopAll() {
        const nsf = this.noteSwitchFade;
        if (nsf) {
          this.clearNoteSwitchFade();
          nsf.fromAudio.pause();
          nsf.fromAudio.src = "";
          URL.revokeObjectURL(nsf.fromUrl);
        }

        const current = this.current;
        if (!current) return;

        current.stopping = true;
        this.clearLoopTimer();
        this.clearFadeTimer();

        for (const audio of [current.activeAudio, current.nextAudio]) {
          if (!audio) continue;
          audio.pause();
          audio.src = "";
        }

        URL.revokeObjectURL(current.url);
        this.current = null;
        stopProgressTimer();
        updateProgressUI();
      },

      clearLoopTimer() {
        const current = this.current;
        if (!current?.loopTimer) return;
        window.clearTimeout(current.loopTimer);
        current.loopTimer = 0;
      },

      clearFadeTimer() {
        const current = this.current;
        if (!current?.fadeTimer) return;
        window.clearInterval(current.fadeTimer);
        current.fadeTimer = 0;
      },

      startNoteSwitchFade(fromAudio, fromUrl, fadeSeconds, newToken) {
        const start = performance.now();
        const durationMs = fadeSeconds * 1000;

        this.noteSwitchFade = {
          fromAudio,
          fromUrl,
          timer: window.setInterval(() => {
            const current = this.current;
            if (!current || current.token !== newToken || current.stopping || current.paused) {
              this.clearNoteSwitchFade();
              fromAudio.pause();
              fromAudio.src = "";
              URL.revokeObjectURL(fromUrl);
              return;
            }

            const progress = clamp((performance.now() - start) / durationMs, 0, 1);
            const master = state.volume;
            fromAudio.volume = (1 - progress) * master;
            current.activeAudio.volume = progress * master;

            if (progress < 1) return;

            this.clearNoteSwitchFade();
            fromAudio.pause();
            fromAudio.src = "";
            URL.revokeObjectURL(fromUrl);
            current.activeAudio.volume = master;
          }, 50)
        };
      },

      clearNoteSwitchFade() {
        const nsf = this.noteSwitchFade;
        if (!nsf) return;
        window.clearInterval(nsf.timer);
        this.noteSwitchFade = null;
      },

      setNoteSwitchFade(seconds) {
        state.noteSwitchFadeSeconds = this.normalizeFade(seconds);
      }
    };

    function cacheDom() {
      Object.assign(dom, {
        body: document.body,
        padGrid: document.getElementById("padGrid"),
        themePicker: document.getElementById("themePicker"),
        themeButton: document.getElementById("themeButton"),
        themeMenu: document.getElementById("themeMenu"),
        settings: document.getElementById("settings"),
        wakeButton: document.getElementById("wakeButton"),
        fullscreenButton: document.getElementById("fullscreenButton"),
        settingsButton: document.getElementById("settingsButton"),
        settingsMenu: document.getElementById("settingsMenu"),
        googleSignInButton: document.getElementById("googleSignInButton"),
        googleSignOutButton: document.getElementById("googleSignOutButton"),
        cloudAvatar: document.getElementById("cloudAvatar"),
        cloudAccountName: document.getElementById("cloudAccountName"),
        cloudAccountStatus: document.getElementById("cloudAccountStatus"),
        cloudStatusLine: document.getElementById("cloudStatusLine"),
        notationToggle: document.getElementById("notationToggle"),
        sharpOption: document.getElementById("sharpOption"),
        flatOption: document.getElementById("flatOption"),
        stopOnThemeChange: document.getElementById("stopOnThemeChange"),
        resetVariationOnLeave: document.getElementById("resetVariationOnLeave"),
        loopFadeSeconds: document.getElementById("loopFadeSeconds"),
        loopFadeValue: document.getElementById("loopFadeValue"),
        noteSwitchFadeSeconds: document.getElementById("noteSwitchFadeSeconds"),
        noteSwitchFadeValue: document.getElementById("noteSwitchFadeValue"),
        showVolumeControl: document.getElementById("showVolumeControl"),
        showProgressControl: document.getElementById("showProgressControl"),
        keepScreenAwake: document.getElementById("keepScreenAwake"),
        animateActivePad: document.getElementById("animateActivePad"),
        swipeVariation: document.getElementById("swipeVariation"),
        volumeStrip: document.getElementById("volumeStrip"),
        volumeSlider: document.getElementById("volumeSlider"),
        progressStrip: document.getElementById("progressStrip"),
        progressSlider: document.getElementById("progressSlider"),
        progressValue: document.getElementById("progressValue"),
        saveCurrentPadConfigButton: document.getElementById("saveCurrentPadConfigButton"),
        saveAllPadsConfigButton: document.getElementById("saveAllPadsConfigButton"),
        appCreator: document.getElementById("appCreator"),
        appVersion: document.getElementById("appVersion"),
        appUpdatedAt: document.getElementById("appUpdatedAt"),
        appGithubRow: document.getElementById("appGithubRow"),
        appGithub: document.getElementById("appGithub"),
        statusLine: document.getElementById("statusLine"),
        offlineStatus: document.getElementById("offlineStatus"),
        zipInput: document.getElementById("zipInput"),
        folderInput: document.getElementById("folderInput"),
        menuBackdrop: document.getElementById("menuBackdrop"),
        toast: document.getElementById("toast")
      });
    }

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    function slugify(value) {
      return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "pad";
    }

    function normalizeFileToken(value) {
      return value
        .normalize("NFC")
        .trim()
        .toLowerCase()
        .replace(/[♯＃]/g, "#")
        .replace(/[♭]/g, "b")
        .replace(/\s+/g, "");
    }

    function formatTime(seconds) {
      if (!Number.isFinite(seconds) || seconds < 0) return "0:00";

      const total = Math.floor(seconds);
      const minutes = Math.floor(total / 60);
      const secs = total % 60;

      return `${minutes}:${String(secs).padStart(2, "0")}`;
    }

    function formatBytes(bytes) {
      const value = Number(bytes) || 0;
      if (value < 1024) return `${value} B`;
      if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
      if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`;
      return `${(value / 1024 / 1024 / 1024).toFixed(1)} GB`;
    }

    function escapeHtml(value) {
      return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char]));
    }

    function setStatus(message) {
      const text = message || "";
      dom.statusLine.textContent = text;
      dom.toast.textContent = text;
      dom.toast.classList.toggle("show", Boolean(text));

      window.clearTimeout(setStatus.timeoutId);

      if (text) {
        setStatus.timeoutId = window.setTimeout(() => dom.toast.classList.remove("show"), 4200);
      }
    }

    function updateConnectivityUi(isOnline) {
      dom.offlineStatus.classList.toggle("hidden", isOnline);
      dom.settingsButton.classList.toggle("offline-dot", !isOnline);
    }

    function initConnectivity() {
      updateConnectivityUi(navigator.onLine);

      window.addEventListener("online", () => {
        updateConnectivityUi(true);
        setStatus("Conexao restaurada.");
      });

      window.addEventListener("offline", () => {
        updateConnectivityUi(false);
        setStatus("Voce esta offline. Pads locais continuam funcionando.");
      });
    }

    function createExternalLink(text, url) {
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = text;
      return link;
    }

    function setTextOrLink(container, text, url) {
      container.replaceChildren(url ? createExternalLink(text, url) : document.createTextNode(text));
    }

    async function loadAppInfo() {
      try {
        const response = await fetch(APP_INFO_URL, { cache: "no-cache" });
        if (!response.ok) throw new Error("app-info indisponível");
        const info = await response.json();
        return { ...DEFAULT_APP_INFO, ...info };
      } catch (error) {
        console.warn(error);
        return { ...DEFAULT_APP_INFO };
      }
    }

    function renderAppInfo(info = DEFAULT_APP_INFO) {
      const creator = info.creator || DEFAULT_APP_INFO.creator;
      const version = info.version || DEFAULT_APP_INFO.version;
      const updatedAt = info.updatedAt || DEFAULT_APP_INFO.updatedAt;
      const githubUrl = info.githubUrl || "";

      setTextOrLink(dom.appCreator, creator, info.creatorUrl || "");
      dom.appVersion.textContent = version;
      dom.appUpdatedAt.textContent = updatedAt;
      dom.appGithubRow.classList.toggle("hidden", !githubUrl);
      setTextOrLink(dom.appGithub, "AtmosPad", githubUrl);
    }

    function renderCloudProfile() {
      const profile = cloudState.profile;
      const configured = cloudState.configured;
      const signedIn = cloudState.signedIn;

      dom.googleSignInButton.disabled = !configured;
      dom.googleSignInButton.classList.toggle("hidden", signedIn);
      dom.googleSignOutButton.classList.toggle("hidden", !signedIn);

      dom.cloudAvatar.replaceChildren();
      dom.cloudAvatar.classList.toggle("has-image", Boolean(profile?.picture));

      if (profile?.picture) {
        const image = document.createElement("img");
        image.src = profile.picture;
        image.alt = "";
        dom.cloudAvatar.appendChild(image);
      } else {
        dom.cloudAvatar.textContent = "G";
      }

      if (!configured) {
        dom.cloudAccountName.textContent = "Google Drive nao configurado";
        dom.cloudAccountStatus.textContent = "Informe o OAuth Client ID em assets/cloud-config.json.";
        dom.cloudStatusLine.textContent = "A nuvem fica desativada ate configurar o Client ID.";
        return;
      }

      if (signedIn) {
        dom.cloudAccountName.textContent = profile?.name || "Google conectado";
        dom.cloudAccountStatus.textContent = "Pasta privada do app no Drive.";
        dom.cloudStatusLine.textContent = "Backups manuais por pad. Mantenha o app aberto durante upload/download.";
        return;
      }

      dom.cloudAccountName.textContent = "Google Drive opcional";
      dom.cloudAccountStatus.textContent = "Funciona sem login.";
      dom.cloudStatusLine.textContent = "Use para salvar/restaurar pads na pasta privada do app.";
    }

    async function initCloudSync() {
      if (!window.AtmosPadCloudSync) {
        cloudState.status = "unavailable";
        renderCloudProfile();
        return;
      }

      cloudSync = new window.AtmosPadCloudSync({ configUrl: CLOUD_CONFIG_URL });
      cloudSync.addEventListener("statechange", event => {
        cloudState = event.detail;
        renderCloudProfile();
        renderThemeMenu();
      });

      try {
        cloudState = await cloudSync.init();
      } catch (error) {
        console.error(error);
        cloudState = { ...cloudState, ready: true, configured: false, status: "error" };
        dom.cloudStatusLine.textContent = error.message;
      }

      renderCloudProfile();
      renderThemeMenu();
    }

    async function ensureCloudSignedIn() {
      if (!cloudSync) throw new Error("Sincronizacao com Google Drive indisponivel.");
      if (!cloudState.configured) throw new Error("Configure o Google OAuth Client ID em assets/cloud-config.json.");
      if (!cloudState.signedIn) {
        cloudState = await cloudSync.signIn();
        renderCloudProfile();
      }
    }

    function setCloudOperation(padId, operation) {
      cloudOperations.set(padId, operation);
      renderThemeMenu();
    }

    function clearCloudOperation(padId) {
      cloudOperations.delete(padId);
      renderThemeMenu();
    }

    async function refreshCloudPads() {
      await ensureCloudSignedIn();
      const backups = await cloudSync.listPadBackups();
      cloudPadMap = new Map(backups.map(file => [file.padId, file]));
      renderThemeMenu();
      return backups;
    }

    function padManifestForBackup(pad) {
      return {
        id: pad.id,
        name: pad.manifest?.name || pad.id,
        creator: pad.manifest?.creator || "Criador desconhecido",
        version: pad.manifest?.version || "1.0.0",
        updatedAt: pad.manifest?.updatedAt || "",
        updateUrl: pad.manifest?.updateUrl || ""
      };
    }

    async function createPadBackupBlob(pad, onProgress) {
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
        mimeType: window.AtmosPadCloudSync?.padBackupMime || "application/zip",
        compression: "STORE"
      }, metadata => {
        if (onProgress) onProgress(Math.round(metadata.percent || 0));
      });
    }

    async function buildPadFromCloudBlob(blob, sourceName) {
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

    async function uploadPadToCloud(padId) {
      const pad = state.pads.find(item => item.id === padId);
      if (!pad || cloudOperations.has(padId)) return;

      await ensureCloudSignedIn();
      setCloudOperation(padId, { type: "upload", progress: 0, text: "Preparando pacote" });

      try {
        const blob = await createPadBackupBlob(pad, percent => {
          setCloudOperation(padId, {
            type: "upload",
            progress: Math.round(percent * 0.35),
            text: `Compactando ${percent}%`
          });
        });

        setCloudOperation(padId, {
          type: "upload",
          progress: 35,
          text: `Enviando ${formatBytes(blob.size)}`
        });

        const backup = await cloudSync.uploadPadBackup({
          pad,
          blob,
          existingFileId: cloudPadMap.get(padId)?.fileId,
          onProgress: progress => {
            setCloudOperation(padId, {
              type: "upload",
              progress: 35 + Math.round((progress.percent || 0) * 0.65),
              text: `Enviando ${progress.percent || 0}%`
            });
          }
        });

        cloudPadMap.set(padId, backup);
        setStatus(`Backup salvo na nuvem: ${pad.manifest.name}`);
      } catch (error) {
        console.error(error);
        setStatus(`${error.message}. Tente entrar novamente e mantenha o app aberto.`);
      } finally {
        clearCloudOperation(padId);
      }
    }

    async function restoreCloudPad(file) {
      const padId = file.padId;
      if (!file?.fileId || cloudOperations.has(padId)) return;

      await ensureCloudSignedIn();
      setCloudOperation(padId, {
        type: "download",
        progress: 0,
        text: `Baixando ${file.size ? formatBytes(file.size) : "pad"}`
      });

      try {
        const blob = await cloudSync.downloadPadBackup(file.fileId, progress => {
          setCloudOperation(padId, {
            type: "download",
            progress: progress.percent || 0,
            text: `Baixando ${progress.percent || 0}%`
          });
        });

        const pad = await buildPadFromCloudBlob(blob, file.name);
        await saveImportedPad(pad, { preserveExistingConfig: false });
        cloudPadMap.set(pad.id, file);
        setStatus(`Pad restaurado da nuvem: ${pad.manifest.name}`);
      } catch (error) {
        console.error(error);
        setStatus(`${error.message}. Nao foi possivel restaurar da nuvem.`);
      } finally {
        clearCloudOperation(padId);
      }
    }

    async function deleteCloudBackup(padId) {
      const file = cloudPadMap.get(padId);
      if (!file?.fileId || cloudOperations.has(padId)) return;

      await ensureCloudSignedIn();
      setCloudOperation(padId, { type: "delete", progress: 0, text: "Excluindo da nuvem" });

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
        clearCloudOperation(padId);
      }
    }

    async function deleteLocalPad(padId) {
      const pad = state.pads.find(item => item.id === padId);
      if (!pad) return;

      window.clearTimeout(padStateSaveTimers.get(padId));
      padStateSaveTimers.delete(padId);
      await deletePadFromDb(padId);

      if (state.activePadId === padId) {
        audioEngine.stopAll();
        state.activePadId = null;
        state.playingNoteId = null;
        state.selectedNoteId = null;
      }

      await loadPads();
      setStatus(`Pad excluido localmente: ${pad.manifest.name}`);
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

    function iconSvg(name) {
      const icons = {
        cloud: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 18H8a5 5 0 1 1 1.1-9.88A6 6 0 0 1 20 11.5 3.5 3.5 0 0 1 17.5 18Z"></path></svg>`,
        upload: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"></path><path d="m7 9 5-5 5 5"></path><path d="M20 16.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2.5"></path></svg>`,
        download: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12"></path><path d="m7 11 5 5 5-5"></path><path d="M20 16.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2.5"></path></svg>`,
        trash: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M6 7l1 14h10l1-14"></path><path d="M9 7V4h6v3"></path></svg>`,
        close: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12"></path><path d="M18 6 6 18"></path></svg>`,
        refresh: `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 0 1-13.66 5.66"></path><path d="M4 12A8 8 0 0 1 17.66 6.34"></path><path d="M17 2v5h5"></path><path d="M7 22v-5H2"></path></svg>`
      };

      return icons[name] || icons.cloud;
    }

    function openDatabase() {
      return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
          const database = request.result;

          if (!database.objectStoreNames.contains(PAD_STORE)) {
            database.createObjectStore(PAD_STORE, { keyPath: "id" });
          }

          if (!database.objectStoreNames.contains(SETTINGS_STORE)) {
            database.createObjectStore(SETTINGS_STORE, { keyPath: "id" });
          }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }

    function store(name, mode = "readonly") {
      return db.transaction(name, mode).objectStore(name);
    }

    function getAllPads() {
      return new Promise((resolve, reject) => {
        const request = store(PAD_STORE).getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    }

    function savePad(pad) {
      return new Promise((resolve, reject) => {
        const request = store(PAD_STORE, "readwrite").put(pad);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    }

    function deletePadFromDb(padId) {
      return new Promise((resolve, reject) => {
        const request = store(PAD_STORE, "readwrite").delete(padId);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    }

    function loadGlobalConfig() {
      return new Promise(resolve => {
        try {
          const request = store(SETTINGS_STORE).get("global");
          request.onsuccess = () => resolve(request.result?.value || null);
          request.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }

    function saveGlobalConfigNow() {
      if (!db) return Promise.resolve();

      return new Promise(resolve => {
        try {
          const request = store(SETTINGS_STORE, "readwrite").put({
            id: "global",
            value: getGlobalConfig()
          });
          request.onsuccess = () => resolve();
          request.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    function scheduleGlobalSave() {
      window.clearTimeout(globalSaveTimer);
      globalSaveTimer = window.setTimeout(saveGlobalConfigNow, 350);
    }

    async function requestPersistentStorage() {
      if (!navigator.storage?.persist) return false;
      try {
        return await navigator.storage.persist();
      } catch {
        return false;
      }
    }

    function getGlobalConfig() {
      return {
        notation: state.notation,
        volume: state.volume,
        showVolumeControl: state.showVolumeControl,
        showProgressControl: state.showProgressControl,
        keepScreenAwake: state.keepScreenAwake,
        animateActivePad: state.animateActivePad,
        swipeVariation: state.swipeVariation
      };
    }

    function getPadConfig() {
      return {
        stopOnThemeChange: state.stopOnThemeChange,
        resetVariationOnLeave: state.resetVariationOnLeave,
        loopFadeSeconds: state.loopFadeSeconds,
        noteSwitchFadeSeconds: state.noteSwitchFadeSeconds
      };
    }

    function applyGlobalConfig(config = DEFAULT_GLOBAL_CONFIG) {
      const merged = { ...DEFAULT_GLOBAL_CONFIG, ...config };
      state.notation = merged.notation === "flat" ? "flat" : "sharp";
      state.volume = clamp(Number(merged.volume ?? 1), 0, 1);
      state.showVolumeControl = Boolean(merged.showVolumeControl);
      state.showProgressControl = Boolean(merged.showProgressControl);
      state.keepScreenAwake = Boolean(merged.keepScreenAwake);
      state.animateActivePad = Boolean(merged.animateActivePad);
      state.swipeVariation = Boolean(merged.swipeVariation);

      dom.sharpOption.classList.toggle("active", state.notation === "sharp");
      dom.flatOption.classList.toggle("active", state.notation === "flat");
      updateSwitch(dom.showVolumeControl, state.showVolumeControl);
      updateSwitch(dom.showProgressControl, state.showProgressControl);
      updateSwitch(dom.keepScreenAwake, state.keepScreenAwake);
      updateSwitch(dom.animateActivePad, state.animateActivePad);
      updateSwitch(dom.swipeVariation, state.swipeVariation);
      updateVolumeUI();
      updateProgressVisibility();
      updateAnimateActivePad();
      audioEngine.setVolume(state.volume);
      updateWakeLock();
      updateWakeButton();
      requestRender();
    }

    function updateAnimateActivePad() {
      dom.body.classList.toggle("animate-active-pad", state.animateActivePad);
    }

    function updateWakeButton() {
      dom.wakeButton.classList.toggle("active", state.keepScreenAwake);
      dom.wakeButton.setAttribute("aria-label", state.keepScreenAwake ? "Desativar manter tela acesa" : "Ativar manter tela acesa");
    }

    function applyPadConfig(config = DEFAULT_PAD_CONFIG) {
      const merged = { ...DEFAULT_PAD_CONFIG, ...config };
      state.stopOnThemeChange = Boolean(merged.stopOnThemeChange);
      state.resetVariationOnLeave = Boolean(merged.resetVariationOnLeave);
      state.loopFadeSeconds = clamp(Number(merged.loopFadeSeconds) || 0, 0, 30);
      state.noteSwitchFadeSeconds = clamp(Number(merged.noteSwitchFadeSeconds) || 0, 0, 30);

      updateSwitch(dom.stopOnThemeChange, state.stopOnThemeChange);
      updateSwitch(dom.resetVariationOnLeave, state.resetVariationOnLeave);
      dom.loopFadeSeconds.value = String(state.loopFadeSeconds);
      dom.loopFadeValue.textContent = `${state.loopFadeSeconds.toFixed(state.loopFadeSeconds % 1 ? 1 : 0)}s`;
      dom.noteSwitchFadeSeconds.value = String(state.noteSwitchFadeSeconds);
      dom.noteSwitchFadeValue.textContent = `${state.noteSwitchFadeSeconds.toFixed(state.noteSwitchFadeSeconds % 1 ? 1 : 0)}s`;
      audioEngine.setLoopFade(state.loopFadeSeconds);
    }

    function updateSwitch(button, enabled) {
      button.classList.toggle("active", enabled);
    }

    function updateVolumeUI() {
      const value = Math.round(state.volume * 100);
      dom.volumeSlider.value = String(value);
      dom.volumeStrip.style.setProperty("--volume-percent", `${value}%`);
      dom.volumeStrip.classList.toggle("muted", value === 0);
      dom.volumeStrip.classList.toggle("hidden", !state.showVolumeControl);
    }

    function updateProgressVisibility() {
      dom.progressStrip.classList.toggle("hidden", !state.showProgressControl);
      updateProgressUI();

      if (state.showProgressControl && audioEngine.current) {
        startProgressTimer();
      } else if (!state.showProgressControl) {
        stopProgressTimer();
      }
    }

    function updateProgressUI() {
      const audio = audioEngine.current?.activeAudio;
      const canShow =
        state.showProgressControl &&
        Boolean(audio) &&
        Number.isFinite(audio.duration) &&
        audio.duration > 0;

      dom.progressSlider.disabled = !canShow;

      if (!canShow) {
        if (!isSeekingProgress) dom.progressSlider.value = "0";
        dom.progressValue.textContent = "0:00 / 0:00";
        return;
      }

      const ratio = clamp(audio.currentTime / audio.duration, 0, 1);

      if (!isSeekingProgress) {
        dom.progressSlider.value = String(Math.round(ratio * 1000));
      }

      dom.progressValue.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}`;
    }

    function startProgressTimer() {
      if (progressTimer || !state.showProgressControl || !audioEngine.current) return;
      progressTimer = window.setInterval(updateProgressUI, 250);
    }

    function stopProgressTimer() {
      if (!progressTimer) return;
      window.clearInterval(progressTimer);
      progressTimer = 0;
    }

    async function requestWakeLock() {
      if (wakeLock || !state.keepScreenAwake || !("wakeLock" in navigator)) return;
      window.clearTimeout(wakeLockRetryTimer);

      try {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => {
          wakeLock = null;

          if (state.keepScreenAwake && document.visibilityState === "visible") {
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

      if (!state.keepScreenAwake || document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;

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
      if (state.keepScreenAwake && document.visibilityState === "visible") {
        await requestWakeLock();
      } else {
        await releaseWakeLock();
      }
    }

    function noteLabel(note) {
      return state.notation === "flat" ? note.flat : note.sharp;
    }

    function getActivePad() {
      return state.pads.find(pad => pad.id === state.activePadId) || null;
    }

    function getPadNoteVariations(pad, noteId) {
      return (pad?.files || [])
        .filter(file => file.noteId === noteId)
        .sort((a, b) => a.variationIndex - b.variationIndex);
    }

    function getAudioFile(noteId, variationIndex) {
      return getActivePad()?.files.find(file => file.noteId === noteId && file.variationIndex === variationIndex) || null;
    }

    function getNoteVariations(noteId) {
      return getPadNoteVariations(getActivePad(), noteId);
    }

    function getVariation(noteId) {
      return state.variationByNote[noteId] || 0;
    }

    function normalizeVariationByNote(pad, variationByNote = {}) {
      const saved = variationByNote && typeof variationByNote === "object" ? variationByNote : {};

      return Object.fromEntries(notes.map(note => {
        const variations = getPadNoteVariations(pad, note.id);
        if (!variations.length) return [note.id, 0];

        const savedIndex = Number(saved[note.id]);
        const variation = variations.find(item => item.variationIndex === savedIndex) || variations[0];
        return [note.id, variation.variationIndex];
      }));
    }

    function sameVariationState(left = {}, right = {}) {
      return notes.every(note => Number(left[note.id] || 0) === Number(right[note.id] || 0));
    }

    function schedulePadStateSave(padId) {
      window.clearTimeout(padStateSaveTimers.get(padId));

      padStateSaveTimers.set(padId, window.setTimeout(async () => {
        padStateSaveTimers.delete(padId);

        const pad = state.pads.find(item => item.id === padId);
        if (!pad) return;

        try {
          await savePad(pad);
        } catch (error) {
          console.error(error);
        }
      }, 300));
    }

    function persistActivePadVariations() {
      const pad = getActivePad();
      if (!pad) return;

      pad.config = {
        ...DEFAULT_PAD_CONFIG,
        ...(pad.config || {}),
        variationByNote: { ...state.variationByNote }
      };
      schedulePadStateSave(pad.id);
    }

    function applyPadVariations(pad = getActivePad()) {
      const previous = pad?.config?.variationByNote || {};
      state.variationByNote = normalizeVariationByNote(pad, previous);

      if (pad && !sameVariationState(previous, state.variationByNote)) {
        persistActivePadVariations();
      }
    }

    function resetNoteVariation(noteId, options = {}) {
      state.variationByNote[noteId] = getNoteVariations(noteId)[0]?.variationIndex || 0;
      if (options.persist) persistActivePadVariations();
    }

    function resetAllVariations(options = {}) {
      for (const note of notes) resetNoteVariation(note.id);
      if (options.persist) persistActivePadVariations();
    }

    function getVariationData(noteId) {
      const variationIndex = getVariation(noteId);
      const audioFile = getAudioFile(noteId, variationIndex);

      return {
        variationIndex,
        variationName: audioFile?.variationName || ""
      };
    }

    function parseAudioFileName(fileName) {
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

    function validateManifest(manifest) {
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

    function getExtension(path) {
      return path.split(".").pop().toLowerCase();
    }

    async function buildPadFromEntries(entries, sourceName) {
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

    async function ensureZipLibrary() {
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

    async function saveImportedPad(pad, options = {}) {
      setStatus("Salvando pad no navegador...");

      const existing = state.pads.find(item => item.id === pad.id);
      const preserveExistingConfig = options.preserveExistingConfig !== false;

      if (preserveExistingConfig && existing?.config) {
        pad.config = { ...DEFAULT_PAD_CONFIG, ...existing.config };
      }

      pad.config = {
        ...DEFAULT_PAD_CONFIG,
        ...(pad.config || {}),
        variationByNote: normalizeVariationByNote(pad, pad.config?.variationByNote)
      };

      await savePad(pad);
      await requestPersistentStorage();
      await loadPads();
      selectPad(pad.id, { force: true, stopAudio: true });
      setStatus(`Pad importado: ${pad.manifest.name}`);
    }

    async function loadPads() {
      state.pads = await getAllPads();
      state.pads.sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));

      if (!state.pads.some(pad => pad.id === state.activePadId)) {
        state.activePadId = state.pads[0]?.id || null;
      }

      applyPadConfig(getActivePad()?.config || DEFAULT_PAD_CONFIG);
      applyPadVariations();
      renderThemeMenu();
      requestRender();
    }

    function renderThemeMenu() {
      dom.themeMenu.innerHTML = "";

      const activePad = getActivePad();
      dom.themeButton.textContent = activePad?.manifest.name || "Nenhum pad";

      const title = document.createElement("div");
      title.className = "pad-menu-title";
      title.textContent = "Pads";
      dom.themeMenu.appendChild(title);

      const list = document.createElement("div");
      list.className = "pad-list";

      if (!state.pads.length) {
        const empty = document.createElement("div");
        empty.className = "theme-item";
        empty.style.pointerEvents = "none";
        empty.innerHTML = `<span class="pad-name">Nenhum pad importado</span><span class="pad-meta">Importe um ZIP ou pasta</span>`;
        list.appendChild(empty);
      } else {
        for (const pad of state.pads) {
          const item = document.createElement("div");
          const cloudFile = cloudPadMap.get(pad.id);
          const cloudStatus = getPadCloudStatus(pad);
          const operation = cloudOperations.get(pad.id);
          const busy = Boolean(operation);
          const hasDeletePanel = pendingDeletePadId === pad.id;
          item.className = `theme-item pad-item${pad.id === state.activePadId ? " active" : ""}${busy ? " syncing" : ""}`;
          item.dataset.padId = pad.id;

          const meta = [
            pad.manifest.creator,
            pad.manifest.version ? `v${pad.manifest.version}` : "",
            pad.manifest.updatedAt || ""
          ].filter(Boolean).join(" · ");

          item.innerHTML = `
            <button class="pad-select" type="button" data-pad-id="${escapeHtml(pad.id)}">
              <span class="pad-name">${escapeHtml(pad.manifest.name)}</span>
              <span class="pad-meta">${escapeHtml(meta || "Sem metadados")}</span>
            </button>
            <div class="pad-item-tools">
              <span class="cloud-status cloud-state-${cloudStatus.state}" title="${escapeHtml(cloudStatus.label)}">${iconSvg("cloud")}</span>
              <button class="pad-icon-button" type="button" data-cloud-action="upload" data-pad-id="${escapeHtml(pad.id)}" aria-label="Salvar backup na nuvem" title="Salvar backup na nuvem" ${busy ? "disabled" : ""}>${iconSvg("upload")}</button>
              <button class="pad-icon-button" type="button" data-cloud-action="download" data-pad-id="${escapeHtml(pad.id)}" aria-label="Restaurar da nuvem" title="Restaurar da nuvem" ${!cloudFile || busy ? "disabled" : ""}>${iconSvg("download")}</button>
              <button class="pad-icon-button danger" type="button" data-cloud-action="delete-cloud" data-pad-id="${escapeHtml(pad.id)}" aria-label="Excluir backup da nuvem" title="Excluir backup da nuvem" ${!cloudFile || busy ? "disabled" : ""}>${iconSvg("trash")}</button>
              <button class="pad-icon-button danger" type="button" data-pad-action="delete" data-pad-id="${escapeHtml(pad.id)}" aria-label="Excluir pad" title="Excluir pad">${iconSvg("close")}</button>
            </div>
            ${operation ? `
              <div class="pad-sync-progress" aria-label="${escapeHtml(operation.text)}">
                <div class="pad-sync-bar" style="width: ${Math.max(0, Math.min(100, Number(operation.progress) || 0))}%"></div>
                <span>${escapeHtml(operation.text)}</span>
              </div>
            ` : ""}
            ${hasDeletePanel ? `
              <div class="delete-panel">
                <div class="delete-warning">${cloudFile ? "Escolha onde excluir. Excluir da nuvem remove o backup deste pad." : "Este pad nao tem backup na nuvem."}</div>
                <div class="delete-options">
                  <button class="menu-button danger" type="button" data-pad-action="delete-local" data-pad-id="${escapeHtml(pad.id)}">Excluir localmente</button>
                  ${cloudFile ? `<button class="menu-button danger" type="button" data-pad-action="delete-cloud" data-pad-id="${escapeHtml(pad.id)}">Excluir da nuvem</button>` : ""}
                  ${cloudFile ? `<button class="menu-button danger strong" type="button" data-pad-action="delete-both" data-pad-id="${escapeHtml(pad.id)}">Excluir ambos</button>` : ""}
                  <button class="menu-button secondary" type="button" data-pad-action="cancel-delete" data-pad-id="${escapeHtml(pad.id)}">Cancelar</button>
                </div>
              </div>
            ` : ""}
          `;

          list.appendChild(item);
        }
      }

      dom.themeMenu.appendChild(list);

      const importTitle = document.createElement("div");
      importTitle.className = "pad-menu-title";
      importTitle.textContent = "Importar";
      dom.themeMenu.appendChild(importTitle);

      const importActions = document.createElement("div");
      importActions.className = "import-actions";
      importActions.innerHTML = `
        <button class="menu-button" id="importZipButton" type="button">ZIP</button>
        <button class="menu-button" id="importFolderButton" type="button">Pasta</button>
      `;
      dom.themeMenu.appendChild(importActions);

      const linkImport = document.createElement("div");
      linkImport.className = "link-import";
      linkImport.innerHTML = `
        <input class="link-input" id="importLinkInput" type="url" placeholder="Link direto do ZIP" />
        <button class="menu-button" id="importLinkButton" type="button">OK</button>
      `;
      dom.themeMenu.appendChild(linkImport);

      const cloudActions = document.createElement("div");
      cloudActions.className = "cloud-import-actions";
      cloudActions.innerHTML = `
        <button class="menu-button primary" id="importCloudButton" type="button">Importar da nuvem</button>
        <button class="menu-button secondary" id="refreshCloudButton" type="button" aria-label="Atualizar nuvem" title="Atualizar nuvem">${iconSvg("refresh")}</button>
      `;
      dom.themeMenu.appendChild(cloudActions);

      if (cloudImportOpen) {
        const cloudList = document.createElement("div");
        cloudList.className = "cloud-import-list";

        if (!cloudState.signedIn) {
          cloudList.innerHTML = `<div class="cloud-import-empty">Entre com Google para listar backups.</div>`;
        } else if (!cloudPadMap.size) {
          cloudList.innerHTML = `<div class="cloud-import-empty">Nenhum backup encontrado na nuvem.</div>`;
        } else {
          for (const file of [...cloudPadMap.values()].sort((a, b) => a.padName.localeCompare(b.padName))) {
            const localExists = state.pads.some(pad => pad.id === file.padId);
            const operation = cloudOperations.get(file.padId);
            cloudList.insertAdjacentHTML("beforeend", `
              <div class="cloud-import-item${operation ? " syncing" : ""}">
                <div class="cloud-import-copy">
                  <span class="pad-name">${escapeHtml(file.padName)}</span>
                  <span class="pad-meta">${escapeHtml([file.version ? `v${file.version}` : "", file.updatedAt, file.size ? formatBytes(file.size) : ""].filter(Boolean).join(" · ") || "Backup na nuvem")}</span>
                </div>
                <button class="menu-button ${localExists ? "secondary" : "primary"}" type="button" data-cloud-action="download-file" data-cloud-file-id="${escapeHtml(file.fileId)}">${localExists ? "Restaurar" : "Baixar"}</button>
              </div>
            `);
          }
        }

        dom.themeMenu.appendChild(cloudList);
      }

      const activeActions = document.createElement("div");
      activeActions.className = "pad-actions single";
      activeActions.innerHTML = `
        ${activePad?.manifest.updateUrl ? `<button class="menu-button" id="updatePadButton" type="button">Atualizar</button>` : ""}
      `;
      if (activePad?.manifest.updateUrl) dom.themeMenu.appendChild(activeActions);
    }

    function selectPad(padId, options = {}) {
      const changed = state.activePadId !== padId;

      if (changed || options.force) {
        const shouldStopAudio = state.stopOnThemeChange || options.stopAudio || options.force;

        if (shouldStopAudio) {
          audioEngine.stopAll();
          state.playingNoteId = null;
          state.selectedNoteId = null;
        }

        state.activePadId = padId;

        applyPadConfig(getActivePad()?.config || DEFAULT_PAD_CONFIG);
        applyPadVariations();
      }

      closeMenus();
      renderThemeMenu();
      requestRender();
      updateMediaSession();
    }

    function closeMenus() {
      dom.themePicker.classList.remove("open");
      dom.settings.classList.remove("open");
      dom.menuBackdrop.classList.remove("active");
      pendingDeletePadId = null;
    }

    function triggerBounce(type) {
      bounceType = type;
      bouncePulse = bouncePulse ? 0 : 1;
      window.clearTimeout(bounceTimer);
      requestRender();

      bounceTimer = window.setTimeout(() => {
        bounceType = null;
        requestRender();
      }, 260);
    }

    function createNoteElement(note) {
      const button = document.createElement("div");

      button.className = "note disabled";
      button.setAttribute("role", "button");
      button.setAttribute("tabindex", "0");
      button.dataset.noteId = note.id;

      button.innerHTML = `
        <div class="variation-number"></div>
        <div></div>
        <div class="note-label"></div>
        <div class="variation-name"><span></span></div>
        <div class="variation-controls">
          <button class="arrow" type="button" data-action="previous" aria-label="Variação anterior">
            <svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6"></path>
            </svg>
          </button>
          <div class="variation-center"></div>
          <button class="arrow" type="button" data-action="next" aria-label="Próxima variação">
            <svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6"></path>
            </svg>
          </button>
        </div>
      `;

      noteRefs.set(note.id, {
        root: button,
        number: button.querySelector(".variation-number"),
        label: button.querySelector(".note-label"),
        name: button.querySelector(".variation-name span"),
        center: button.querySelector(".variation-center")
      });

      return button;
    }

    function renderNote(note) {
      const ref = noteRefs.get(note.id);
      if (!ref) return;

      const hasVariations = Boolean(getActivePad() && getNoteVariations(note.id).length);
      const isSelected = state.selectedNoteId === note.id;
      const isPlaying = state.playingNoteId === note.id && !audioEngine.current?.paused;
      const { variationIndex, variationName } = getVariationData(note.id);
      const bounceClass = isSelected && bounceType === BOUNCE_VARIATION
        ? bouncePulse ? " variation-bounce-a" : " variation-bounce-b"
        : "";
      const colorClass = hasVariations ? ` var-color-${((variationIndex || 1) - 1) % 20 + 1}` : "";

      ref.root.className = `note${colorClass}${hasVariations ? "" : " disabled"}${isSelected ? " selected" : ""}${isPlaying ? " playing" : ""}${bounceClass}`;
      ref.root.setAttribute("aria-disabled", String(!hasVariations));
      ref.root.setAttribute("aria-pressed", String(isPlaying && !audioEngine.current?.paused));
      ref.root.setAttribute("aria-label", `${noteLabel(note)}${variationName ? `, ${variationName}` : ""}`);
      ref.root.setAttribute("tabindex", hasVariations ? "0" : "-1");
      ref.number.textContent = hasVariations ? variationIndex : "";
      ref.label.textContent = noteLabel(note);
      ref.name.textContent = hasVariations ? variationName : "";
      ref.center.textContent = hasVariations ? variationName : "";
    }

    function render() {
      renderFrame = 0;
      dom.body.classList.toggle("is-playing", Boolean(state.playingNoteId && !audioEngine.current?.paused));
      for (const note of notes) renderNote(note);
    }

    function requestRender() {
      if (renderFrame) return;
      renderFrame = requestAnimationFrame(render);
    }

    function setupPads() {
      dom.padGrid.replaceChildren(...notes.map(createNoteElement));
      render();
    }

    async function toggleNotation() {
      state.notation = state.notation === "sharp" ? "flat" : "sharp";
      dom.sharpOption.classList.toggle("active", state.notation === "sharp");
      dom.flatOption.classList.toggle("active", state.notation === "flat");
      requestRender();
      scheduleGlobalSave();
    }

    function stopNote(noteId) {
      if (state.resetVariationOnLeave) resetNoteVariation(noteId, { persist: true });
      audioEngine.stop(noteId);
      state.playingNoteId = null;
      state.selectedNoteId = null;
      requestRender();
      updateMediaSession();
    }

    async function togglePauseActiveNote(noteId) {
      if (state.playingNoteId !== noteId) return;

      if (audioEngine.current?.paused) {
        await audioEngine.resume();
        requestWakeLock();
      } else {
        audioEngine.pause();
      }

      state.selectedNoteId = noteId;
      requestRender();
      updateMediaSession();
    }

    async function toggleNote(noteId) {
      if (!getActivePad() || !getNoteVariations(noteId).length) return;

      const activeNoteId = state.playingNoteId;

      if (activeNoteId === noteId) {
        stopNote(noteId);
        return;
      }

      if (state.resetVariationOnLeave && activeNoteId && activeNoteId !== noteId) {
        resetNoteVariation(activeNoteId, { persist: true });
      }

      if (!getVariation(noteId)) resetNoteVariation(noteId, { persist: true });

      const didPlay = await audioEngine.play(noteId, getVariation(noteId));
      if (!didPlay) {
        state.playingNoteId = null;
        state.selectedNoteId = null;
        requestRender();
        updateMediaSession();
        return;
      }

      state.playingNoteId = noteId;
      state.selectedNoteId = noteId;
      requestWakeLock();
      requestRender();
      updateMediaSession();
    }

    async function changeActiveVariation(direction) {
      const activeNoteId = state.playingNoteId || state.selectedNoteId;
      const variations = activeNoteId ? getNoteVariations(activeNoteId) : [];
      if (!activeNoteId || !variations.length) return;

      const indexes = variations.map(item => item.variationIndex);
      const currentPos = indexes.indexOf(getVariation(activeNoteId));
      let nextPos = currentPos + direction;

      if (nextPos < 0) nextPos = indexes.length - 1;
      if (nextPos >= indexes.length) nextPos = 0;

      const previousVariation = state.variationByNote[activeNoteId];
      state.variationByNote[activeNoteId] = indexes[nextPos];
      const didPlay = await audioEngine.play(activeNoteId, getVariation(activeNoteId));
      if (!didPlay) {
        state.variationByNote[activeNoteId] = previousVariation;
        requestRender();
        return;
      }

      state.playingNoteId = activeNoteId;
      state.selectedNoteId = activeNoteId;
      persistActivePadVariations();
      triggerBounce(BOUNCE_VARIATION);
      requestWakeLock();
      requestRender();
      updateMediaSession();
    }

    function navigateNote(direction) {
      const available = notes.filter(note => getNoteVariations(note.id).length > 0);
      if (!available.length) return;

      const activeNoteId = state.playingNoteId || state.selectedNoteId;

      if (!activeNoteId) {
        toggleNote(direction > 0 ? available[0].id : available[available.length - 1].id);
        return;
      }

      const currentIdx = available.findIndex(n => n.id === activeNoteId);
      let nextIdx = (currentIdx === -1 ? 0 : currentIdx) + direction;
      if (nextIdx < 0) nextIdx = available.length - 1;
      if (nextIdx >= available.length) nextIdx = 0;

      const target = available[nextIdx];
      if (target.id !== activeNoteId) toggleNote(target.id);
    }

    function updateMediaSession() {
      if (!("mediaSession" in navigator)) return;

      const ms = navigator.mediaSession;
      const activeNoteId = state.playingNoteId || state.selectedNoteId;

      if (!activeNoteId) {
        ms.playbackState = "none";
        ms.metadata = null;
        return;
      }

      const pad = getActivePad();
      const note = notes.find(n => n.id === activeNoteId);
      const { variationName } = getVariationData(activeNoteId);

      const title = variationName
        ? `${noteLabel(note)} – ${variationName}`
        : noteLabel(note);

      ms.metadata = new MediaMetadata({
        title,
        artist: pad?.manifest.creator || DEFAULT_APP_INFO.creator,
        album: pad?.manifest.name || "AtmosPad",
        artwork: [{ src: "./assets/icon.svg", type: "image/svg+xml", sizes: "any" }]
      });

      ms.playbackState = audioEngine.current?.paused ? "paused" : "playing";
    }

    function setupMediaSessionHandlers() {
      if (!("mediaSession" in navigator)) return;

      const ms = navigator.mediaSession;
      const trySet = (action, fn) => {
        try { ms.setActionHandler(action, fn); } catch {}
      };

      trySet("play", () => {
        const id = state.playingNoteId || state.selectedNoteId;
        if (id && audioEngine.current?.paused) togglePauseActiveNote(id);
      });

      trySet("pause", () => {
        if (state.playingNoteId) togglePauseActiveNote(state.playingNoteId);
      });

      trySet("stop", () => {
        const id = state.playingNoteId || state.selectedNoteId;
        if (id) stopNote(id);
      });

      trySet("previoustrack", () => navigateNote(-1));
      trySet("nexttrack", () => navigateNote(1));

      trySet("seekbackward", () => changeActiveVariation(-1));
      trySet("seekforward", () => changeActiveVariation(1));
    }

    function startGesture(event) {
      const ignored = event.target.closest(".header, .arrow, .menu");
      const noteId = event.target.closest(".note")?.dataset.noteId ?? null;

      const gesture = {
        startX: event.clientX,
        startY: event.clientY,
        noteId,
        ignored: Boolean(ignored),
        longPressTriggered: false,
        longPressTimer: 0
      };

      if (!gesture.ignored && noteId && state.playingNoteId === noteId) {
        gesture.longPressTimer = window.setTimeout(() => {
          const activeGesture = state.gestures.get(event.pointerId);
          if (!activeGesture) return;

          activeGesture.longPressTriggered = true;
          togglePauseActiveNote(noteId);
        }, LONG_PRESS_MS);
      }

      state.gestures.set(event.pointerId, gesture);
    }

    function finishGesture(event) {
      const gesture = state.gestures.get(event.pointerId);
      if (!gesture) return;

      state.gestures.delete(event.pointerId);
      window.clearTimeout(gesture.longPressTimer);

      if (gesture.ignored || gesture.longPressTriggered) return;

      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      const absX = Math.abs(dx);
      const distance = Math.hypot(dx, dy);
      const hasActiveNote = Boolean(state.playingNoteId || state.selectedNoteId);
      const isSwipe = state.swipeVariation && hasActiveNote && distance > SWIPE_TOTAL_DISTANCE && absX > SWIPE_MIN_HORIZONTAL;
      const isTap = !isSwipe && distance < TAP_DISTANCE && Boolean(gesture.noteId);

      if (isSwipe) {
        const now = performance.now();
        if (now - state.lastSwipeAt < SWIPE_COOLDOWN_MS) return;
        state.lastSwipeAt = now;
        changeActiveVariation(dx > 0 ? -1 : 1);
        return;
      }

      if (isTap) toggleNote(gesture.noteId);
    }

    function bindEvents() {
      dom.padGrid.addEventListener("pointerdown", event => {
        const arrow = event.target.closest(".arrow");

        if (arrow) {
          event.stopPropagation();
          changeActiveVariation(arrow.dataset.action === "next" ? 1 : -1);
          return;
        }

        startGesture(event);
      }, { passive: true });

      dom.padGrid.addEventListener("pointermove", event => {
        const gesture = state.gestures.get(event.pointerId);
        if (!gesture?.longPressTimer) return;

        const distance = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);

        if (distance > TAP_DISTANCE) {
          window.clearTimeout(gesture.longPressTimer);
          gesture.longPressTimer = 0;
        }
      }, { passive: true });

      dom.padGrid.addEventListener("pointerup", finishGesture, { passive: true });

      dom.padGrid.addEventListener("pointercancel", event => {
        const gesture = state.gestures.get(event.pointerId);
        if (gesture?.longPressTimer) window.clearTimeout(gesture.longPressTimer);
        state.gestures.delete(event.pointerId);
      }, { passive: true });

      dom.padGrid.addEventListener("keydown", event => {
        const noteId = event.target.closest(".note")?.dataset.noteId;
        if (!noteId || !["Enter", " "].includes(event.key)) return;

        event.preventDefault();
        toggleNote(noteId);
      });

      dom.themeButton.addEventListener("click", event => {
        event.stopPropagation();
        dom.settings.classList.remove("open");
        renderThemeMenu();
        dom.themePicker.classList.toggle("open");
        dom.menuBackdrop.classList.toggle("active", dom.themePicker.classList.contains("open"));
      });

      dom.themeMenu.addEventListener("click", onThemeMenuClick);
      dom.settingsButton.addEventListener("click", onSettingsClick);
      dom.settingsMenu.addEventListener("click", event => event.stopPropagation());
      dom.googleSignInButton.addEventListener("click", async () => {
        try {
          await ensureCloudSignedIn();
          await refreshCloudPads();
          setStatus("Google Drive conectado.");
        } catch (error) {
          console.error(error);
          setStatus(error.message);
        }
      });
      dom.googleSignOutButton.addEventListener("click", async () => {
        if (!cloudSync) return;
        await cloudSync.signOut();
        cloudPadMap = new Map();
        cloudImportOpen = false;
        renderThemeMenu();
        setStatus("Google Drive desconectado.");
      });
      dom.notationToggle.addEventListener("click", toggleNotation);

      dom.stopOnThemeChange.addEventListener("click", () => {
        state.stopOnThemeChange = !state.stopOnThemeChange;
        updateSwitch(dom.stopOnThemeChange, state.stopOnThemeChange);
      });

      dom.resetVariationOnLeave.addEventListener("click", () => {
        state.resetVariationOnLeave = !state.resetVariationOnLeave;
        updateSwitch(dom.resetVariationOnLeave, state.resetVariationOnLeave);

        if (state.resetVariationOnLeave) {
          resetAllVariations({ persist: true });
          requestRender();
        }
      });

      dom.loopFadeSeconds.addEventListener("input", () => {
        audioEngine.setLoopFade(Number(dom.loopFadeSeconds.value) || 0);
        dom.loopFadeValue.textContent = `${state.loopFadeSeconds.toFixed(state.loopFadeSeconds % 1 ? 1 : 0)}s`;
      });

      dom.noteSwitchFadeSeconds.addEventListener("input", () => {
        audioEngine.setNoteSwitchFade(Number(dom.noteSwitchFadeSeconds.value) || 0);
        dom.noteSwitchFadeValue.textContent = `${state.noteSwitchFadeSeconds.toFixed(state.noteSwitchFadeSeconds % 1 ? 1 : 0)}s`;
      });

      dom.volumeSlider.addEventListener("input", () => {
        audioEngine.setVolume(Number(dom.volumeSlider.value) / 100);
        updateVolumeUI();
        scheduleGlobalSave();
      });

      dom.progressSlider.addEventListener("pointerdown", () => {
        isSeekingProgress = true;
      });

      dom.progressSlider.addEventListener("input", () => {
        const ratio = Number(dom.progressSlider.value) / 1000;
        const audio = audioEngine.current?.activeAudio;

        dom.progressValue.textContent =
          audio && Number.isFinite(audio.duration) && audio.duration > 0
            ? `${formatTime(audio.duration * ratio)} / ${formatTime(audio.duration)}`
            : "0:00 / 0:00";
      });

      dom.progressSlider.addEventListener("change", () => {
        isSeekingProgress = false;
        audioEngine.seekByRatio(Number(dom.progressSlider.value) / 1000);
      });

      dom.progressSlider.addEventListener("pointerup", () => {
        isSeekingProgress = false;
      });

      dom.showVolumeControl.addEventListener("click", () => {
        state.showVolumeControl = !state.showVolumeControl;
        updateSwitch(dom.showVolumeControl, state.showVolumeControl);
        updateVolumeUI();
        scheduleGlobalSave();
      });

      dom.showProgressControl.addEventListener("click", () => {
        state.showProgressControl = !state.showProgressControl;
        updateSwitch(dom.showProgressControl, state.showProgressControl);
        updateProgressVisibility();
        scheduleGlobalSave();
      });

      dom.keepScreenAwake.addEventListener("click", () => {
        state.keepScreenAwake = !state.keepScreenAwake;
        updateSwitch(dom.keepScreenAwake, state.keepScreenAwake);
        updateWakeButton();
        updateWakeLock();
        scheduleGlobalSave();
      });

      dom.animateActivePad.addEventListener("click", () => {
        state.animateActivePad = !state.animateActivePad;
        updateSwitch(dom.animateActivePad, state.animateActivePad);
        updateAnimateActivePad();
        scheduleGlobalSave();
      });

      dom.swipeVariation.addEventListener("click", () => {
        state.swipeVariation = !state.swipeVariation;
        updateSwitch(dom.swipeVariation, state.swipeVariation);
        scheduleGlobalSave();
      });

      dom.wakeButton.addEventListener("click", event => {
        event.stopPropagation();
        state.keepScreenAwake = !state.keepScreenAwake;
        updateSwitch(dom.keepScreenAwake, state.keepScreenAwake);
        updateWakeButton();
        updateWakeLock();
        scheduleGlobalSave();
      });

      dom.fullscreenButton.addEventListener("click", async event => {
        event.stopPropagation();

        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen();
          } else {
            await document.documentElement.requestFullscreen();
          }
        } catch {
          setStatus("Tela cheia não foi permitida pelo navegador.");
        }
      });

      dom.saveCurrentPadConfigButton.addEventListener("click", async () => {
        if (!state.activePadId) {
          setStatus("Nenhum pad selecionado.");
          return;
        }

        await saveConfigForPad(state.activePadId, getPadConfig());
        setStatus("Configuração salva no pad atual.");
      });

      dom.saveAllPadsConfigButton.addEventListener("click", async () => {
        if (!state.pads.length) {
          setStatus("Nenhum pad importado.");
          return;
        }

        const config = getPadConfig();

        for (const pad of state.pads) {
          pad.config = {
            ...DEFAULT_PAD_CONFIG,
            ...(pad.config || {}),
            ...config,
            variationByNote: normalizeVariationByNote(pad, pad.config?.variationByNote)
          };
          await savePad(pad);
        }

        setStatus("Configuração salva em todos os pads.");
      });

      dom.zipInput.addEventListener("change", async () => {
        const file = dom.zipInput.files?.[0];
        dom.zipInput.value = "";
        if (!file) return;

        try {
          await importZipFile(file);
        } catch (error) {
          console.error(error);
          setStatus(error.message);
        }
      });

      dom.folderInput.addEventListener("change", async () => {
        const files = dom.folderInput.files;
        dom.folderInput.value = "";
        if (!files?.length) return;

        try {
          await importFolderFiles(files);
        } catch (error) {
          console.error(error);
          setStatus(error.message);
        }
      });

      dom.menuBackdrop.addEventListener("click", event => {
        event.stopPropagation();
        closeMenus();
      });

      document.addEventListener("click", closeMenus);

      document.addEventListener("visibilitychange", () => {
        updateWakeLock();
      });

      window.addEventListener("focus", () => {
        updateWakeLock();
      });

      window.addEventListener("pageshow", () => {
        updateWakeLock();
      });

      window.addEventListener("beforeunload", releaseWakeLock);

      window.addEventListener("error", event => {
        console.error(event.error || event.message);
        setStatus(`Erro no app: ${event.message}`);
      });
    }

    function findCloudFileById(fileId) {
      return [...cloudPadMap.values()].find(file => file.fileId === fileId) || null;
    }

    async function handleCloudAction(button) {
      const action = button.dataset.cloudAction;
      const padId = button.dataset.padId;

      if (action === "upload") {
        await uploadPadToCloud(padId);
        return;
      }

      if (action === "download") {
        const file = cloudPadMap.get(padId);
        if (file) await restoreCloudPad(file);
        return;
      }

      if (action === "download-file") {
        const file = findCloudFileById(button.dataset.cloudFileId);
        if (file) await restoreCloudPad(file);
        return;
      }

      if (action === "delete-cloud") {
        pendingDeletePadId = padId;
        renderThemeMenu();
      }
    }

    async function handlePadAction(button) {
      const action = button.dataset.padAction;
      const padId = button.dataset.padId;

      if (action === "delete") {
        pendingDeletePadId = pendingDeletePadId === padId ? null : padId;
        renderThemeMenu();
        return;
      }

      if (action === "cancel-delete") {
        pendingDeletePadId = null;
        renderThemeMenu();
        return;
      }

      if (action === "delete-local") {
        pendingDeletePadId = null;
        await deleteLocalPad(padId);
        return;
      }

      if (action === "delete-cloud") {
        pendingDeletePadId = null;
        await deleteCloudBackup(padId);
        return;
      }

      if (action === "delete-both") {
        pendingDeletePadId = null;
        const deletedCloud = await deleteCloudBackup(padId);
        if (deletedCloud) await deleteLocalPad(padId);
      }
    }

    async function onThemeMenuClick(event) {
      event.stopPropagation();

      const padSelect = event.target.closest(".pad-select");
      const cloudAction = event.target.closest("[data-cloud-action]");
      const padAction = event.target.closest("[data-pad-action]");
      const importZip = event.target.closest("#importZipButton");
      const importFolder = event.target.closest("#importFolderButton");
      const importLink = event.target.closest("#importLinkButton");
      const importCloud = event.target.closest("#importCloudButton");
      const refreshCloud = event.target.closest("#refreshCloudButton");
      const updatePad = event.target.closest("#updatePadButton");

      if (cloudAction) {
        await handleCloudAction(cloudAction);
        return;
      }

      if (padAction) {
        await handlePadAction(padAction);
        return;
      }

      if (padSelect?.dataset.padId) {
        selectPad(padSelect.dataset.padId);
        return;
      }

      if (importZip) {
        dom.zipInput.click();
        return;
      }

      if (importFolder) {
        dom.folderInput.click();
        return;
      }

      if (importLink) {
        const input = dom.themeMenu.querySelector("#importLinkInput");

        try {
          await importZipLink(input?.value.trim());
        } catch (error) {
          console.error(error);
          setStatus(`${error.message}. Se for Drive/OneDrive, pode ser bloqueio de CORS; use ZIP local.`);
        }

        return;
      }

      if (importCloud || refreshCloud) {
        try {
          cloudImportOpen = true;
          await refreshCloudPads();
          setStatus("Lista da nuvem atualizada.");
        } catch (error) {
          console.error(error);
          setStatus(error.message);
          renderThemeMenu();
        }
        return;
      }

      if (updatePad) {
        const pad = getActivePad();
        if (!pad?.manifest.updateUrl) return;

        try {
          await importZipLink(pad.manifest.updateUrl);
        } catch (error) {
          console.error(error);
          setStatus(`${error.message}. Não foi possível atualizar o pad.`);
        }

        return;
      }
    }

    function onSettingsClick(event) {
      event.stopPropagation();
      dom.themePicker.classList.remove("open");
      dom.settings.classList.toggle("open");
      dom.menuBackdrop.classList.toggle("active", dom.settings.classList.contains("open"));
    }

    async function saveConfigForPad(padId, config) {
      const pad = state.pads.find(item => item.id === padId);
      if (!pad) return false;

      pad.config = {
        ...DEFAULT_PAD_CONFIG,
        ...(pad.config || {}),
        ...config,
        variationByNote: normalizeVariationByNote(pad, pad.config?.variationByNote)
      };
      await savePad(pad);
      return true;
    }

    async function deleteSelectedPad() {
      if (!state.activePadId) return;

      const pad = getActivePad();
      window.clearTimeout(padStateSaveTimers.get(state.activePadId));
      padStateSaveTimers.delete(state.activePadId);
      await deletePadFromDb(state.activePadId);
      audioEngine.stopAll();
      state.activePadId = null;
      state.playingNoteId = null;
      state.selectedNoteId = null;
      await loadPads();
      setStatus(`Pad excluído: ${pad?.manifest.name || ""}`);
    }

    async function init() {
      cacheDom();
      setupPads();
      bindEvents();
      applyPadConfig(DEFAULT_PAD_CONFIG);
      applyGlobalConfig(DEFAULT_GLOBAL_CONFIG);
      renderAppInfo(DEFAULT_APP_INFO);
      renderCloudProfile();
      renderThemeMenu();
      loadAppInfo().then(renderAppInfo);
      initCloudSync();

      try {
        db = await openDatabase();
        applyGlobalConfig(await loadGlobalConfig() || DEFAULT_GLOBAL_CONFIG);
        await loadPads();
      } catch (error) {
        console.error(error);
        setStatus(`Erro ao abrir biblioteca local: ${error.message}`);
        renderThemeMenu();
        requestRender();
      }

      setupMediaSessionHandlers();
      updateWakeLock();
      initConnectivity();
    }

    init();
