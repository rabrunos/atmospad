import {
  DEFAULT_GLOBAL_CONFIG,
  DEFAULT_PAD_CONFIG,
  MAX_LYRICS_FONT_STEP,
  MIN_LYRICS_FONT_STEP
} from "../config/defaults.js";
import { notes } from "../config/notes.js";
import { resolveSupportedLanguage } from "../i18n/index.js";
import { clamp } from "../utils/math.js";

export function getGlobalConfig(state) {
  return {
    language: state.language,
    notation: state.notation,
    volume: state.volume,
    showVolumeControl: state.showVolumeControl,
    showProgressControl: state.showProgressControl,
    keepScreenAwake: state.keepScreenAwake,
    animateActivePad: state.animateActivePad,
    swipeVariation: state.swipeVariation,
    showPadsInLyrics: state.showPadsInLyrics,
    lyricsFontStep: state.lyricsFontStep
  };
}

export function getPadConfig(state) {
  return {
    stopOnThemeChange: state.stopOnThemeChange,
    resetVariationOnLeave: state.resetVariationOnLeave,
    loopFadeSeconds: state.loopFadeSeconds,
    noteSwitchFadeSeconds: state.noteSwitchFadeSeconds
  };
}

export function normalizeGlobalConfig(config = DEFAULT_GLOBAL_CONFIG) {
  const merged = { ...DEFAULT_GLOBAL_CONFIG, ...config };

  return {
    language: resolveSupportedLanguage(merged.language) || DEFAULT_GLOBAL_CONFIG.language,
    notation: merged.notation === "flat" ? "flat" : "sharp",
    volume: clamp(Number(merged.volume ?? 1), 0, 1),
    showVolumeControl: Boolean(merged.showVolumeControl),
    showProgressControl: Boolean(merged.showProgressControl),
    keepScreenAwake: Boolean(merged.keepScreenAwake),
    animateActivePad: Boolean(merged.animateActivePad),
    swipeVariation: Boolean(merged.swipeVariation),
    showPadsInLyrics: Boolean(merged.showPadsInLyrics),
    lyricsFontStep: clamp(
      Math.round(Number(merged.lyricsFontStep) || 0),
      MIN_LYRICS_FONT_STEP,
      MAX_LYRICS_FONT_STEP
    )
  };
}

export function normalizePadConfig(config = DEFAULT_PAD_CONFIG) {
  const merged = { ...DEFAULT_PAD_CONFIG, ...config };

  return {
    ...merged,
    stopOnThemeChange: Boolean(merged.stopOnThemeChange),
    resetVariationOnLeave: Boolean(merged.resetVariationOnLeave),
    loopFadeSeconds: clamp(Number(merged.loopFadeSeconds) || 0, 0, 30),
    noteSwitchFadeSeconds: clamp(Number(merged.noteSwitchFadeSeconds) || 0, 0, 30)
  };
}

export function getPadNoteVariations(pad, noteId) {
  return (pad?.files || [])
    .filter(file => file.noteId === noteId)
    .sort((a, b) => a.variationIndex - b.variationIndex);
}

export function normalizeVariationByNote(pad, variationByNote = {}) {
  const saved = variationByNote && typeof variationByNote === "object" ? variationByNote : {};

  return Object.fromEntries(notes.map(note => {
    const variations = getPadNoteVariations(pad, note.id);
    if (!variations.length) return [note.id, 0];

    const savedIndex = Number(saved[note.id]);
    const variation = variations.find(item => item.variationIndex === savedIndex) || variations[0];
    return [note.id, variation.variationIndex];
  }));
}

export function sameVariationState(left = {}, right = {}) {
  return notes.every(note => Number(left[note.id] || 0) === Number(right[note.id] || 0));
}
