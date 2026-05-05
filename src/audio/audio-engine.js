import { clamp } from "../utils/math.js";

export function createAudioEngine({
  getAudioFile,
  setStatus,
  startProgressTimer,
  state,
  stopProgressTimer,
  updateProgressUI
}) {
  return {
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
}
