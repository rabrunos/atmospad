import {
  LONG_PRESS_MS,
  SWIPE_COOLDOWN_MS,
  SWIPE_MIN_HORIZONTAL,
  SWIPE_TOTAL_DISTANCE,
  TAP_DISTANCE
} from "../config/constants.js";

export function createGestureController({ getState, isSwipeEnabled = state => state.swipeVariation, onLongPress, onSwipe, onTap }) {
  const gestures = new Map();

  function start(event) {
    const ignored = event.target.closest(".header, .arrow, .menu");
    const noteId = event.target.closest(".note")?.dataset.noteId ?? null;
    const state = getState();

    const gesture = {
      startX: event.clientX,
      startY: event.clientY,
      noteId,
      ignored: Boolean(ignored),
      longPressTriggered: false,
      longPressTimer: 0
    };

    if (!gesture.ignored && noteId && state.playingNoteId === noteId) {
      gesture.longPressTimer = window.setTimeout(() => {
        const activeGesture = gestures.get(event.pointerId);
        if (!activeGesture) return;

        activeGesture.longPressTriggered = true;
        onLongPress(noteId);
      }, LONG_PRESS_MS);
    }

    gestures.set(event.pointerId, gesture);
  }

  function move(event) {
    const gesture = gestures.get(event.pointerId);
    if (!gesture?.longPressTimer) return;

    const distance = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);

    if (distance > TAP_DISTANCE) {
      window.clearTimeout(gesture.longPressTimer);
      gesture.longPressTimer = 0;
    }
  }

  function finish(event) {
    const gesture = gestures.get(event.pointerId);
    if (!gesture) return;

    gestures.delete(event.pointerId);
    window.clearTimeout(gesture.longPressTimer);

    if (gesture.ignored || gesture.longPressTriggered) return;

    const state = getState();
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    const absX = Math.abs(dx);
    const distance = Math.hypot(dx, dy);
    const hasActiveNote = Boolean(state.playingNoteId || state.selectedNoteId);
    const isSwipe = isSwipeEnabled(state) && hasActiveNote && distance > SWIPE_TOTAL_DISTANCE && absX > SWIPE_MIN_HORIZONTAL;
    const isTap = !isSwipe && distance < TAP_DISTANCE && Boolean(gesture.noteId);

    if (isSwipe) {
      const now = performance.now();
      if (now - state.lastSwipeAt < SWIPE_COOLDOWN_MS) return;
      state.lastSwipeAt = now;
      onSwipe(dx > 0 ? -1 : 1);
      return;
    }

    if (isTap) onTap(gesture.noteId);
  }

  function cancel(event) {
    const gesture = gestures.get(event.pointerId);
    if (gesture?.longPressTimer) window.clearTimeout(gesture.longPressTimer);
    gestures.delete(event.pointerId);
  }

  return {
    cancel,
    finish,
    move,
    start
  };
}
