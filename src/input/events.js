import { t } from "../i18n/index.js";

export function bindAppEvents(options) {
  const {
    audioEngine,
    changeActiveVariation,
    closeMenus,
    dom,
    ensureCloudSignedIn,
    gestureController,
    importFolderFiles,
    importZipFile,
    onLyricsPadsVisibilityChange,
    onLanguageChange,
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
  } = options;

  dom.padGrid.addEventListener("pointerdown", event => {
    const arrow = event.target.closest(".arrow");

    if (arrow) {
      event.stopPropagation();
      changeActiveVariation(arrow.dataset.action === "next" ? 1 : -1);
      return;
    }

    gestureController.start(event);
  }, { passive: true });

  dom.padGrid.addEventListener("pointermove", event => {
    gestureController.move(event);
  }, { passive: true });

  dom.padGrid.addEventListener("pointerup", event => {
    gestureController.finish(event);
  }, { passive: true });

  dom.padGrid.addEventListener("pointercancel", event => {
    gestureController.cancel(event);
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
      setStatus(t("status.googleConnected"));
    } catch (error) {
      console.error(error);
      setStatus(error.message);
    }
  });

  dom.googleSignOutButton.addEventListener("click", signOutCloud);
  dom.languageSelect.addEventListener("change", () => onLanguageChange(dom.languageSelect.value));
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

  progressUi.bindSlider({
    onSeekByRatio: ratio => audioEngine.seekByRatio(ratio)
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

  dom.showPadsInLyrics.addEventListener("click", () => {
    state.showPadsInLyrics = !state.showPadsInLyrics;
    updateSwitch(dom.showPadsInLyrics, state.showPadsInLyrics);
    onLyricsPadsVisibilityChange();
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
      await toggleFullscreen();
    } catch {
      setStatus(t("status.fullscreenDenied"));
    }
  });

  dom.saveCurrentPadConfigButton.addEventListener("click", saveCurrentPadConfig);
  dom.saveAllPadsConfigButton.addEventListener("click", saveAllPadsConfig);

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
  document.addEventListener("visibilitychange", updateWakeLock);
  window.addEventListener("focus", updateWakeLock);
  window.addEventListener("pageshow", updateWakeLock);
  window.addEventListener("beforeunload", releaseWakeLock);

  window.addEventListener("error", event => {
    console.error(event.error || event.message);
    setStatus(t("status.appError", { message: event.message }));
  });
}
