import { notes } from "../config/notes.js";
import { DEFAULT_APP_INFO } from "../config/defaults.js";
import { MEDIA_SESSION_ICON_URL } from "../config/constants.js";

export function createMediaSessionController({
  audioEngine,
  getActivePad,
  getPlayingNoteId,
  getSelectedNoteId,
  getVariationData,
  noteLabel,
  onTogglePause,
  onStop,
  onNavigate,
  onChangeVariation
}) {
  function update() {
    if (!("mediaSession" in navigator)) return;

    const ms = navigator.mediaSession;
    const activeNoteId = getPlayingNoteId() || getSelectedNoteId();

    if (!activeNoteId) {
      ms.playbackState = "none";
      ms.metadata = null;
      return;
    }

    const pad = getActivePad();
    const note = notes.find(n => n.id === activeNoteId);
    const { variationName } = getVariationData(activeNoteId);
    const title = variationName ? `${noteLabel(note)} – ${variationName}` : noteLabel(note);

    ms.metadata = new MediaMetadata({
      title,
      artist: pad?.manifest.creator || DEFAULT_APP_INFO.creator,
      album: pad?.manifest.name || "AtmosPad",
      artwork: [{ src: MEDIA_SESSION_ICON_URL, type: "image/svg+xml", sizes: "any" }]
    });

    ms.playbackState = audioEngine.current?.paused ? "paused" : "playing";
  }

  function setup() {
    if (!("mediaSession" in navigator)) return;

    const ms = navigator.mediaSession;
    const trySet = (action, fn) => { try { ms.setActionHandler(action, fn); } catch {} };

    trySet("play", () => {
      const id = getPlayingNoteId() || getSelectedNoteId();
      if (id && audioEngine.current?.paused) onTogglePause(id);
    });

    trySet("pause", () => {
      const id = getPlayingNoteId();
      if (id) onTogglePause(id);
    });

    trySet("stop", () => {
      const id = getPlayingNoteId() || getSelectedNoteId();
      if (id) onStop(id);
    });

    trySet("previoustrack", () => onNavigate(-1));
    trySet("nexttrack", () => onNavigate(1));
    trySet("seekbackward", () => onChangeVariation(-1));
    trySet("seekforward", () => onChangeVariation(1));
  }

  return { update, setup };
}
