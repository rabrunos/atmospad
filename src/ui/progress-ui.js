import { formatTime } from "../utils/format.js";
import { clamp } from "../utils/math.js";

export function createProgressUiController({ dom, getAudioEngine, isEnabled }) {
  let progressTimer = 0;
  let isSeekingProgress = false;

  function getActiveAudio() {
    return getAudioEngine().current?.activeAudio || null;
  }

  function update() {
    const audio = getActiveAudio();
    const canShow =
      isEnabled() &&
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

  function startTimer() {
    if (progressTimer || !isEnabled() || !getAudioEngine().current) return;
    progressTimer = window.setInterval(update, 250);
  }

  function stopTimer() {
    if (!progressTimer) return;
    window.clearInterval(progressTimer);
    progressTimer = 0;
  }

  function updateVisibility() {
    dom.progressStrip.classList.toggle("hidden", !isEnabled());
    update();

    if (isEnabled() && getAudioEngine().current) {
      startTimer();
    } else if (!isEnabled()) {
      stopTimer();
    }
  }

  function bindSlider({ onSeekByRatio }) {
    dom.progressSlider.addEventListener("pointerdown", () => {
      isSeekingProgress = true;
    });

    dom.progressSlider.addEventListener("input", () => {
      const ratio = Number(dom.progressSlider.value) / 1000;
      const audio = getActiveAudio();

      dom.progressValue.textContent =
        audio && Number.isFinite(audio.duration) && audio.duration > 0
          ? `${formatTime(audio.duration * ratio)} / ${formatTime(audio.duration)}`
          : "0:00 / 0:00";
    });

    dom.progressSlider.addEventListener("change", () => {
      isSeekingProgress = false;
      onSeekByRatio(Number(dom.progressSlider.value) / 1000);
    });

    dom.progressSlider.addEventListener("pointerup", () => {
      isSeekingProgress = false;
    });
  }

  return {
    bindSlider,
    startTimer,
    stopTimer,
    update,
    updateVisibility
  };
}
