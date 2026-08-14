import { DEFAULT_GLOBAL_CONFIG, DEFAULT_PAD_CONFIG } from "../config/defaults.js";
import { notes } from "../config/notes.js";

export const state = {
  language: DEFAULT_GLOBAL_CONFIG.language,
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
  showPadsInLyrics: DEFAULT_GLOBAL_CONFIG.showPadsInLyrics,
  lyricsFontStep: DEFAULT_GLOBAL_CONFIG.lyricsFontStep,
  selectedNoteId: null,
  playingNoteId: null,
  variationByNote: Object.fromEntries(notes.map(note => [note.id, 0])),
  pads: [],
  lastSwipeAt: 0
};
