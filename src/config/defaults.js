export const DEFAULT_APP_INFO = {
  name: "AtmosPad",
  creator: "Rafael Bruno",
  creatorUrl: "",
  version: "0.7.6",
  updatedAt: "2026-05-06",
  githubUrl: ""
};

// Broad corruption guard; the practical A+ limit is measured from the active Lyrics layout.
export const MIN_LYRICS_FONT_STEP = -3;
export const MAX_LYRICS_FONT_STEP = 256;

export const DEFAULT_GLOBAL_CONFIG = {
  language: "en",
  notation: "sharp",
  volume: 1,
  showVolumeControl: true,
  showProgressControl: false,
  keepScreenAwake: true,
  animateActivePad: false,
  swipeVariation: true,
  showPadsInLyrics: true,
  lyricsFontStep: 0
};

export const DEFAULT_PAD_CONFIG = {
  stopOnThemeChange: true,
  resetVariationOnLeave: false,
  loopFadeSeconds: 0,
  noteSwitchFadeSeconds: 0
};
