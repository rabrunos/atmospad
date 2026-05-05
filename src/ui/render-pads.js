import { t } from "../i18n/index.js";

export function createPadsRenderer(options) {
  const {
    dom,
    notes,
    getActivePad,
    getAudioEngine,
    getBounceState,
    getNoteVariations,
    getState,
    getVariationData,
    noteLabel,
    variationBounceType
  } = options;

  const noteRefs = new Map();
  let renderFrame = 0;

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
        <button class="arrow" type="button" data-action="previous">
          <svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6"></path>
          </svg>
        </button>
        <div class="variation-center"></div>
        <button class="arrow" type="button" data-action="next">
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
      center: button.querySelector(".variation-center"),
      previous: button.querySelector('[data-action="previous"]'),
      next: button.querySelector('[data-action="next"]')
    });

    return button;
  }

  function renderNote(note) {
    const ref = noteRefs.get(note.id);
    if (!ref) return;

    const state = getState();
    const audioEngine = getAudioEngine();
    const { type: bounceType, pulse: bouncePulse } = getBounceState();
    const hasVariations = Boolean(getActivePad() && getNoteVariations(note.id).length);
    const isSelected = state.selectedNoteId === note.id;
    const isPlaying = state.playingNoteId === note.id && !audioEngine.current?.paused;
    const { variationIndex, variationName } = getVariationData(note.id);
    const bounceClass = isSelected && bounceType === variationBounceType
      ? bouncePulse ? " variation-bounce-a" : " variation-bounce-b"
      : "";
    const colorClass = hasVariations ? ` var-color-${((variationIndex || 1) - 1) % 20 + 1}` : "";
    const variationAria = variationName ? t("pads.ariaVariation", { variation: variationName }) : "";

    ref.root.className = `note${colorClass}${hasVariations ? "" : " disabled"}${isSelected ? " selected" : ""}${isPlaying ? " playing" : ""}${bounceClass}`;
    ref.root.setAttribute("aria-disabled", String(!hasVariations));
    ref.root.setAttribute("aria-pressed", String(isPlaying && !audioEngine.current?.paused));
    ref.root.setAttribute("aria-label", hasVariations
      ? t("pads.noteAria", { note: noteLabel(note), variation: variationAria })
      : t("pads.noteUnavailableAria", { note: noteLabel(note) }));
    ref.root.setAttribute("tabindex", hasVariations ? "0" : "-1");
    ref.previous.setAttribute("aria-label", t("pads.previousVariation"));
    ref.next.setAttribute("aria-label", t("pads.nextVariation"));
    ref.number.textContent = hasVariations ? variationIndex : "";
    ref.label.textContent = noteLabel(note);
    ref.name.textContent = hasVariations ? variationName : "";
    ref.center.textContent = hasVariations ? variationName : "";
  }

  function render() {
    const state = getState();
    renderFrame = 0;
    dom.body.classList.toggle("is-playing", Boolean(state.playingNoteId && !getAudioEngine().current?.paused));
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

  return {
    requestRender,
    setupPads
  };
}
