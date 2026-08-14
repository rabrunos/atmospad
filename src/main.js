import { createAudioEngine } from "./audio/audio-engine.js";
import { initConnectivity } from "./browser/connectivity.js";
import { toggleFullscreen } from "./browser/fullscreen.js";
import { createMediaSessionController } from "./browser/media-session.js";
import { createWakeLockController } from "./browser/wake-lock.js";
import { BOUNCE_VARIATION } from "./config/constants.js";
import { DEFAULT_APP_INFO, DEFAULT_PAD_CONFIG } from "./config/defaults.js";
import { notes } from "./config/notes.js";
import { createCloudManager } from "./cloud/cloud-manager.js";
import { resolveInitialLanguage, setLanguage, t } from "./i18n/index.js";
import { state } from "./state/app-state.js";
import { openDatabase } from "./storage/indexed-db.js";
import {
  deletePadFromDb,
  getAllPads,
  loadGlobalConfig,
  saveGlobalConfig,
  savePad
} from "./storage/pad-storage.js";
import {
  getGlobalConfig,
  getPadConfig,
  getPadNoteVariations,
  normalizeGlobalConfig,
  normalizePadConfig,
  normalizeVariationByNote,
  sameVariationState
} from "./pads/pad-config.js";
import { bindAppEvents } from "./input/events.js";
import { createGestureController } from "./input/gestures.js";
import { createPadLoader } from "./pads/pad-loader.js";
import { loadAppInfo, renderAppInfo } from "./ui/app-info-ui.js";
import { cacheDom } from "./ui/dom.js";
import { renderLocalizedUi } from "./ui/localized-ui.js";
import { createHolyricsReturnController } from "./ui/holyrics-return-ui.js";
import { createMenuController } from "./ui/menu-controller.js";
import { createProgressUiController } from "./ui/progress-ui.js";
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
const padLoader = createPadLoader({ setStatus, saveImportedPad });

let db = null;
let bounceType = null;
let bouncePulse = 0;
let bounceTimer = 0;
let globalSaveTimer = 0;
const padStateSaveTimers = new Map();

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
  isSwipeEnabled: currentState => currentState.swipeVariation || dom.body?.classList.contains("lyrics-mode"),
  onLongPress: noteId => togglePauseActiveNote(noteId),
  onSwipe: direction => changeActiveVariation(direction),
  onTap: noteId => toggleNote(noteId)
});

const cloudManager = createCloudManager({
  setStatus,
  saveImportedPad,
  onUpdate() {
    renderCloudProfileUi(dom, cloudManager.getState());
    menuController?.renderThemeMenu();
  }
});

const mediaSessionController = createMediaSessionController({
  audioEngine,
  getActivePad,
  getPlayingNoteId: () => state.playingNoteId,
  getSelectedNoteId: () => state.selectedNoteId,
  getVariationData,
  noteLabel,
  onTogglePause: id => togglePauseActiveNote(id),
  onStop: id => stopNote(id),
  onNavigate: direction => navigateNote(direction),
  onChangeVariation: direction => changeActiveVariation(direction)
});

const menuController = createMenuController({
  dom,
  state,
  cloudManager,
  getActivePad,
  padLoader,
  setStatus,
  selectPad,
  deleteLocalPad
});

const holyricsReturnController = createHolyricsReturnController({
  dom,
  closeMenus: menuController.closeMenus,
  getShowPadsInLyrics: () => state.showPadsInLyrics,
  getLyricsFontStep: () => state.lyricsFontStep,
  onLyricsFontStepChange(step) {
    state.lyricsFontStep = step;
    scheduleGlobalSave();
  },
  requestPersistentStorage
});

function setStatus(message) {
  setStatusMessage(dom, message);
}

function refreshLocalizedUi() {
  renderLocalizedUi(dom);
  holyricsReturnController.refreshLocalizedUi();
  renderGlobalSettingsUi(dom, state);
  renderPadSettingsUi(dom, state);
  renderCloudProfileUi(dom, cloudManager.getState());
  menuController.renderThemeMenu();
  padsRenderer.requestRender();
  mediaSessionController.update();
}

function applyLanguage(language) {
  state.language = setLanguage(language);
}

function changeLanguage(language) {
  const previousLanguage = state.language;
  applyLanguage(language);
  refreshLocalizedUi();

  if (state.language !== previousLanguage) {
    if (db) {
      saveGlobalConfig(db, getGlobalConfig(state));
    } else {
      scheduleGlobalSave();
    }
    setStatus(t("status.languageChanged"));
  }
}

async function requestPersistentStorage() {
  if (!navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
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

function getVariationData(noteId) {
  const variationIndex = getVariation(noteId);
  const audioFile = getAudioFile(noteId, variationIndex);
  return { variationIndex, variationName: audioFile?.variationName || "" };
}

function noteLabel(note) {
  return state.notation === "flat" ? note.flat : note.sharp;
}

function scheduleGlobalSave() {
  window.clearTimeout(globalSaveTimer);
  globalSaveTimer = window.setTimeout(() => {
    if (!db) return;
    saveGlobalConfig(db, getGlobalConfig(state));
  }, 350);
}

function schedulePadStateSave(padId) {
  window.clearTimeout(padStateSaveTimers.get(padId));

  padStateSaveTimers.set(padId, window.setTimeout(async () => {
    padStateSaveTimers.delete(padId);
    const pad = state.pads.find(item => item.id === padId);
    if (!pad) return;
    try {
      await savePad(db, pad);
    } catch (error) {
      console.error(error);
    }
  }, 300));
}

function persistActivePadVariations(immediate = false) {
  const pad = getActivePad();
  if (!pad) return;

  pad.config = {
    ...DEFAULT_PAD_CONFIG,
    ...(pad.config || {}),
    variationByNote: { ...state.variationByNote }
  };

  if (immediate && db) {
    window.clearTimeout(padStateSaveTimers.get(pad.id));
    padStateSaveTimers.delete(pad.id);
    savePad(db, pad).catch(console.error);
  } else {
    schedulePadStateSave(pad.id);
  }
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
  if (options.persist) persistActivePadVariations(true);
}

function resetAllVariations(options = {}) {
  for (const note of notes) resetNoteVariation(note.id);
  if (options.persist) persistActivePadVariations(true);
}

function applyGlobalConfig(config = null) {
  const merged = normalizeGlobalConfig({
    ...(config || {}),
    language: resolveInitialLanguage(config?.language)
  });
  applyLanguage(merged.language);
  state.notation = merged.notation;
  state.volume = merged.volume;
  state.showVolumeControl = merged.showVolumeControl;
  state.showProgressControl = merged.showProgressControl;
  state.keepScreenAwake = merged.keepScreenAwake;
  state.animateActivePad = merged.animateActivePad;
  state.swipeVariation = merged.swipeVariation;
  state.showPadsInLyrics = merged.showPadsInLyrics;
  state.lyricsFontStep = merged.lyricsFontStep;

  renderLocalizedUi(dom);
  renderGlobalSettingsUi(dom, state);
  renderCloudProfileUi(dom, cloudManager.getState());
  progressUi.updateVisibility();
  audioEngine.setVolume(state.volume);
  wakeLockController.updateWakeLock();
  holyricsReturnController.refreshLayout();
  padsRenderer.requestRender();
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

async function saveImportedPad(pad, options = {}) {
  setStatus(t("status.savingPad"));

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

  await savePad(db, pad);
  await requestPersistentStorage();
  await loadPads();
  selectPad(pad.id, { force: true, stopAudio: true });
  setStatus(t("status.padImported", { name: pad.manifest.name }));
}

async function loadPads() {
  state.pads = await getAllPads(db);
  state.pads.sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));

  if (!state.pads.some(pad => pad.id === state.activePadId)) {
    state.activePadId = state.pads[0]?.id || null;
  }

  applyPadConfig(getActivePad()?.config || DEFAULT_PAD_CONFIG);
  applyPadVariations();
  menuController.renderThemeMenu();
  padsRenderer.requestRender();
}

async function deleteLocalPad(padId) {
  const pad = state.pads.find(item => item.id === padId);
  if (!pad) return;

  window.clearTimeout(padStateSaveTimers.get(padId));
  padStateSaveTimers.delete(padId);
  await deletePadFromDb(db, padId);

  if (state.activePadId === padId) {
    audioEngine.stopAll();
    state.activePadId = null;
    state.playingNoteId = null;
    state.selectedNoteId = null;
  }

  await loadPads();
  setStatus(t("status.padDeletedLocal", { name: pad.manifest.name }));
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
  await savePad(db, pad);
  return true;
}

async function saveCurrentPadConfig() {
  if (!state.activePadId) {
    setStatus(t("status.noPadSelected"));
    return;
  }

  await saveConfigForPad(state.activePadId, getPadConfig(state));
  setStatus(t("status.padConfigSavedCurrent"));
}

async function saveAllPadsConfig() {
  if (!state.pads.length) {
    setStatus(t("status.noPadsImported"));
    return;
  }

  const config = getPadConfig(state);

  for (const pad of state.pads) {
    pad.config = {
      ...DEFAULT_PAD_CONFIG,
      ...(pad.config || {}),
      ...config,
      variationByNote: normalizeVariationByNote(pad, pad.config?.variationByNote)
    };
    await savePad(db, pad);
  }

  setStatus(t("status.padConfigSavedAll"));
}

async function deleteSelectedPad() {
  if (!state.activePadId) return;

  const pad = getActivePad();
  window.clearTimeout(padStateSaveTimers.get(state.activePadId));
  padStateSaveTimers.delete(state.activePadId);
  await deletePadFromDb(db, state.activePadId);
  audioEngine.stopAll();
  state.activePadId = null;
  state.playingNoteId = null;
  state.selectedNoteId = null;
  await loadPads();
  setStatus(t("status.padDeleted", { name: pad?.manifest.name || "" }));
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

  menuController.closeMenus();
  menuController.renderThemeMenu();
  padsRenderer.requestRender();
  mediaSessionController.update();
}

function triggerBounce(type) {
  bounceType = type;
  bouncePulse = bouncePulse ? 0 : 1;
  window.clearTimeout(bounceTimer);
  padsRenderer.requestRender();

  bounceTimer = window.setTimeout(() => {
    bounceType = null;
    padsRenderer.requestRender();
  }, 260);
}

async function toggleNotation() {
  state.notation = state.notation === "sharp" ? "flat" : "sharp";
  dom.sharpOption.classList.toggle("active", state.notation === "sharp");
  dom.flatOption.classList.toggle("active", state.notation === "flat");
  padsRenderer.requestRender();
  scheduleGlobalSave();
}

function stopNote(noteId) {
  if (state.resetVariationOnLeave) resetNoteVariation(noteId, { persist: true });
  audioEngine.stop(noteId);
  state.playingNoteId = null;
  state.selectedNoteId = null;
  padsRenderer.requestRender();
  mediaSessionController.update();
}

async function togglePauseActiveNote(noteId) {
  if (state.playingNoteId !== noteId) return;

  if (audioEngine.current?.paused) {
    await audioEngine.resume();
    wakeLockController.requestWakeLock();
  } else {
    audioEngine.pause();
  }

  state.selectedNoteId = noteId;
  padsRenderer.requestRender();
  mediaSessionController.update();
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
    padsRenderer.requestRender();
    mediaSessionController.update();
    return;
  }

  state.playingNoteId = noteId;
  state.selectedNoteId = noteId;
  wakeLockController.requestWakeLock();
  padsRenderer.requestRender();
  mediaSessionController.update();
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
    padsRenderer.requestRender();
    return;
  }

  state.playingNoteId = activeNoteId;
  state.selectedNoteId = activeNoteId;
  persistActivePadVariations(true);
  triggerBounce(BOUNCE_VARIATION);
  wakeLockController.requestWakeLock();
  padsRenderer.requestRender();
  mediaSessionController.update();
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

function updateProgressUI() {
  progressUi.update();
}

function startProgressTimer() {
  progressUi.startTimer();
}

function stopProgressTimer() {
  progressUi.stopTimer();
}

function bindEvents() {
  bindAppEvents({
    audioEngine,
    changeActiveVariation,
    closeMenus: menuController.closeMenus,
    dom,
    ensureCloudSignedIn: () => cloudManager.ensureSignedIn(),
    gestureController,
    importFolderFiles: files => padLoader.importFolderFiles(files),
    importZipFile: file => padLoader.importZipFile(file),
    onLyricsPadsVisibilityChange: () => holyricsReturnController.refreshLayout(),
    onLanguageChange: changeLanguage,
    onSettingsClick: menuController.onSettingsClick,
    onThemeMenuClick: menuController.onThemeMenuClick,
    progressUi,
    refreshCloudPads: () => cloudManager.refresh(),
    releaseWakeLock: () => wakeLockController.releaseWakeLock(),
    renderThemeMenu: menuController.renderThemeMenu,
    requestRender: () => padsRenderer.requestRender(),
    resetAllVariations,
    saveAllPadsConfig,
    saveCurrentPadConfig,
    scheduleGlobalSave,
    setStatus,
    signOutCloud: () => cloudManager.signOut(),
    state,
    toggleFullscreen,
    toggleNotation,
    toggleNote,
    updateAnimateActivePad: () => updateAnimateActivePadUi(dom, state),
    updateProgressVisibility: () => progressUi.updateVisibility(),
    updateSwitch: updateSwitchUi,
    updateVolumeUI: () => updateVolumeUi(dom, state),
    updateWakeButton: () => updateWakeButtonUi(dom, state),
    updateWakeLock: () => wakeLockController.updateWakeLock()
  });
}

async function init() {
  cacheDom(dom);
  applyLanguage(resolveInitialLanguage());
  renderLocalizedUi(dom);
  padsRenderer.setupPads();
  bindEvents();
  holyricsReturnController.init();
  applyPadConfig(DEFAULT_PAD_CONFIG);
  applyGlobalConfig();
  renderAppInfo(dom, DEFAULT_APP_INFO);
  renderCloudProfileUi(dom, cloudManager.getState());
  menuController.renderThemeMenu();
  loadAppInfo().then(info => renderAppInfo(dom, info));
  cloudManager.init();

  try {
    db = await openDatabase();
    applyGlobalConfig(await loadGlobalConfig(db));
    await loadPads();
  } catch (error) {
    console.error(error);
    setStatus(t("status.localLibraryOpenError", { message: error.message }));
    menuController.renderThemeMenu();
    padsRenderer.requestRender();
  }

  mediaSessionController.setup();
  wakeLockController.updateWakeLock();
  initConnectivity(dom, setStatus);
}

init();
