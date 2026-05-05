    import { AtmosPadCloudSync } from "./cloud/cloud-sync.js";
    import { createAudioEngine } from "./audio/audio-engine.js";
    import { initConnectivity } from "./browser/connectivity.js";
    import { toggleFullscreen } from "./browser/fullscreen.js";
    import { createWakeLockController } from "./browser/wake-lock.js";
    import {
      BOUNCE_VARIATION,
      CLOUD_CONFIG_URL,
      MEDIA_SESSION_ICON_URL,
    } from "./config/constants.js";
    import {
      DEFAULT_APP_INFO,
      DEFAULT_GLOBAL_CONFIG,
      DEFAULT_PAD_CONFIG
    } from "./config/defaults.js";
    import { notes } from "./config/notes.js";
    import { state } from "./state/app-state.js";
    import { openDatabase } from "./storage/indexed-db.js";
    import {
      deletePadFromDb as deletePadRecord,
      getAllPads as getAllStoredPads,
      loadGlobalConfig as loadStoredGlobalConfig,
      saveGlobalConfig as saveStoredGlobalConfig,
      savePad as savePadRecord
    } from "./storage/pad-storage.js";
    import {
      getGlobalConfig as getGlobalConfigFromState,
      getPadConfig as getPadConfigFromState,
      getPadNoteVariations,
      normalizeGlobalConfig,
      normalizePadConfig,
      normalizeVariationByNote,
      sameVariationState
    } from "./pads/pad-config.js";
    import {
      buildPadFromCloudBlob as buildPadFromCloudBackup,
      createPadBackupBlob as createPadBackupPackage
    } from "./pads/pad-backup.js";
    import { bindAppEvents } from "./input/events.js";
    import { createGestureController } from "./input/gestures.js";
    import { createPadLoader } from "./pads/pad-loader.js";
    import { formatBytes } from "./utils/format.js";
    import { loadAppInfo, renderAppInfo } from "./ui/app-info-ui.js";
    import { cacheDom } from "./ui/dom.js";
    import { createProgressUiController } from "./ui/progress-ui.js";
    import { renderThemeMenu as renderThemeMenuUi } from "./ui/render-menus.js";
    import { createPadsRenderer } from "./ui/render-pads.js";
    import {
      renderCloudProfile as renderCloudProfileUi,
      renderGlobalSettingsUi,
      renderPadSettingsUi,
      updateAnimateActivePad as updateAnimateActivePadUi,
      updateSwitch as updateSwitchUi,
      updateVolumeUi,
      updateWakeButton as updateWakeButtonUi
    } from "./ui/render-settings.js";
    import { setStatusMessage } from "./ui/toast.js";

    const dom = {};
    const wakeLockController = createWakeLockController(() => state.keepScreenAwake);
    const padLoader = createPadLoader({
      setStatus,
      saveImportedPad
    });

    let db = null;
    let bounceType = null;
    let bouncePulse = 0;
    let bounceTimer = 0;
    let globalSaveTimer = 0;
    const padStateSaveTimers = new Map();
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

    const audioEngine = createAudioEngine({
      getAudioFile,
      setStatus,
      startProgressTimer,
      state,
      stopProgressTimer,
      updateProgressUI
    });

    const progressUi = createProgressUiController({
      dom,
      getAudioEngine: () => audioEngine,
      isEnabled: () => state.showProgressControl
    });

    const padsRenderer = createPadsRenderer({
      dom,
      notes,
      getActivePad,
      getAudioEngine: () => audioEngine,
      getBounceState: () => ({ type: bounceType, pulse: bouncePulse }),
      getNoteVariations,
      getState: () => state,
      getVariationData,
      noteLabel,
      variationBounceType: BOUNCE_VARIATION
    });

    const gestureController = createGestureController({
      getState: () => state,
      onLongPress: noteId => togglePauseActiveNote(noteId),
      onSwipe: direction => changeActiveVariation(direction),
      onTap: noteId => toggleNote(noteId)
    });

    function setStatus(message) {
      setStatusMessage(dom, message);
    }

    function renderCloudProfile() {
      renderCloudProfileUi(dom, cloudState);
    }

    async function initCloudSync() {
      cloudSync = new AtmosPadCloudSync({ configUrl: CLOUD_CONFIG_URL });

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
      if (!cloudState.configured) throw new Error("Configure o Google OAuth Client ID em assets/data/cloud-config.json.");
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

    async function createPadBackupBlob(pad, onProgress) {
      return createPadBackupPackage(pad, {
        mimeType: AtmosPadCloudSync.padBackupMime || "application/zip",
        onProgress
      });
    }

    async function buildPadFromCloudBlob(blob, sourceName) {
      return buildPadFromCloudBackup(blob, sourceName);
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

    function getAllPads() {
      return getAllStoredPads(db);
    }

    function savePad(pad) {
      return savePadRecord(db, pad);
    }

    function deletePadFromDb(padId) {
      return deletePadRecord(db, padId);
    }

    function loadGlobalConfig() {
      return loadStoredGlobalConfig(db);
    }

    function saveGlobalConfigNow() {
      if (!db) return Promise.resolve();
      return saveStoredGlobalConfig(db, getGlobalConfig());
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
      return getGlobalConfigFromState(state);
    }

    function getPadConfig() {
      return getPadConfigFromState(state);
    }

    function applyGlobalConfig(config = DEFAULT_GLOBAL_CONFIG) {
      const merged = normalizeGlobalConfig(config);
      state.notation = merged.notation;
      state.volume = merged.volume;
      state.showVolumeControl = merged.showVolumeControl;
      state.showProgressControl = merged.showProgressControl;
      state.keepScreenAwake = merged.keepScreenAwake;
      state.animateActivePad = merged.animateActivePad;
      state.swipeVariation = merged.swipeVariation;

      renderGlobalSettingsUi(dom, state);
      updateProgressVisibility();
      audioEngine.setVolume(state.volume);
      updateWakeLock();
      requestRender();
    }

    function updateAnimateActivePad() {
      updateAnimateActivePadUi(dom, state);
    }

    function updateWakeButton() {
      updateWakeButtonUi(dom, state);
    }

    function applyPadConfig(config = DEFAULT_PAD_CONFIG) {
      const merged = normalizePadConfig(config);
      state.stopOnThemeChange = merged.stopOnThemeChange;
      state.resetVariationOnLeave = merged.resetVariationOnLeave;
      state.loopFadeSeconds = merged.loopFadeSeconds;
      state.noteSwitchFadeSeconds = merged.noteSwitchFadeSeconds;

      renderPadSettingsUi(dom, state);
      audioEngine.setLoopFade(state.loopFadeSeconds);
    }

    function updateSwitch(button, enabled) {
      updateSwitchUi(button, enabled);
    }

    function updateVolumeUI() {
      updateVolumeUi(dom, state);
    }

    function updateProgressVisibility() {
      progressUi.updateVisibility();
    }

    function updateProgressUI() {
      progressUi.update();
    }

    function startProgressTimer() {
      progressUi.startTimer();
    }

    function stopProgressTimer() {
      progressUi.stopTimer();
    }

    async function requestWakeLock() {
      await wakeLockController.requestWakeLock();
    }

    async function releaseWakeLock() {
      await wakeLockController.releaseWakeLock();
    }

    async function updateWakeLock() {
      await wakeLockController.updateWakeLock();
    }

    function noteLabel(note) {
      return state.notation === "flat" ? note.flat : note.sharp;
    }

    function getActivePad() {
      return state.pads.find(pad => pad.id === state.activePadId) || null;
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

    async function importZipFile(file) {
      await padLoader.importZipFile(file);
    }

    async function importFolderFiles(fileList) {
      await padLoader.importFolderFiles(fileList);
    }

    async function importZipLink(url) {
      await padLoader.importZipLink(url);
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
      renderThemeMenuUi({
        dom,
        activePad: getActivePad(),
        cloudImportOpen,
        cloudOperations,
        cloudPadMap,
        cloudState,
        getPadCloudStatus,
        pendingDeletePadId,
        pads: state.pads
      });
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

    function requestRender() {
      padsRenderer.requestRender();
    }

    function setupPads() {
      padsRenderer.setupPads();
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
        artwork: [{ src: MEDIA_SESSION_ICON_URL, type: "image/svg+xml", sizes: "any" }]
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

    async function signOutCloud() {
      if (!cloudSync) return;
      await cloudSync.signOut();
      cloudPadMap = new Map();
      cloudImportOpen = false;
      renderThemeMenu();
      setStatus("Google Drive desconectado.");
    }

    async function saveCurrentPadConfig() {
      if (!state.activePadId) {
        setStatus("Nenhum pad selecionado.");
        return;
      }

      await saveConfigForPad(state.activePadId, getPadConfig());
      setStatus("Configuração salva no pad atual.");
    }

    async function saveAllPadsConfig() {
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
    }

    function bindEvents() {
      bindAppEvents({
        audioEngine,
        changeActiveVariation,
        closeMenus,
        dom,
        ensureCloudSignedIn,
        gestureController,
        importFolderFiles,
        importZipFile,
        onSettingsClick,
        onThemeMenuClick,
        progressUi,
        refreshCloudPads,
        releaseWakeLock,
        renderThemeMenu,
        requestRender,
        resetAllVariations,
        saveAllPadsConfig,
        saveCurrentPadConfig,
        scheduleGlobalSave,
        setStatus,
        signOutCloud,
        state,
        toggleFullscreen,
        toggleNotation,
        toggleNote,
        updateAnimateActivePad,
        updateProgressVisibility,
        updateSwitch,
        updateVolumeUI,
        updateWakeButton,
        updateWakeLock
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
      cacheDom(dom);
      setupPads();
      bindEvents();
      applyPadConfig(DEFAULT_PAD_CONFIG);
      applyGlobalConfig(DEFAULT_GLOBAL_CONFIG);
      renderAppInfo(dom, DEFAULT_APP_INFO);
      renderCloudProfile();
      renderThemeMenu();
      loadAppInfo().then(info => renderAppInfo(dom, info));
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
      initConnectivity(dom, setStatus);
    }

    init();
