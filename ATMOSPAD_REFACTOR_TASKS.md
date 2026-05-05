# ATMOSPAD_REFACTOR_TASKS

Purpose: track the modular refactor step by step.

Use this file together with `AGENTS.md` and `ATMOSPAD_REFACTOR_MAP.md`.

## How to Use

1. Read `AGENTS.md`.
2. Read `ATMOSPAD_REFACTOR_MAP.md`.
3. Read this file.
4. Pick the first unchecked task in `Next Tasks`.
5. Move only one responsibility at a time.
6. Keep the app working after the task.
7. Update `sw.js` and bump `CACHE_NAME` when imported static files change.
8. When a task is done, mark it with `[x]` and add a short note under `Completed Notes`.

Do not commit unless the user explicitly asks.

---

## Next Tasks

- [x] Extract static config and pure helpers from `src/main.js`.
- [x] Extract DOM caching into `src/ui/dom.js`.
- [ ] Extract toast/status UI into `src/ui/toast.js`.
- [ ] Extract app info load/render into `src/ui/app-info-ui.js`.
- [ ] Extract connectivity UI/events into `src/browser/connectivity.js`.
- [ ] Extract wake lock behavior into `src/browser/wake-lock.js`.
- [ ] Extract fullscreen behavior into `src/browser/fullscreen.js`.
- [ ] Extract progress bar UI into `src/ui/progress-ui.js`.
- [ ] Extract IndexedDB low-level helpers into `src/storage/indexed-db.js`.
- [ ] Extract pad/global settings persistence into `src/storage/pad-storage.js`.
- [ ] Extract pad config helpers into `src/pads/pad-config.js`.
- [ ] Extract pad parsing helpers into `src/pads/pad-parser.js`.
- [ ] Extract ZIP/folder/link import flow into `src/pads/pad-loader.js`.
- [ ] Extract cloud backup package create/restore into `src/pads/pad-backup.js`.
- [ ] Restore/rewrite real Google Drive sync in `src/cloud/cloud-sync.js` as an ES Module.
- [ ] Extract note grid rendering into `src/ui/render-pads.js`.
- [ ] Extract theme/cloud/settings menu rendering into `src/ui/render-menus.js` and `src/ui/render-settings.js`.
- [ ] Extract gesture detection into `src/input/gestures.js`.
- [ ] Extract event binding/actions into `src/input/events.js`.
- [ ] Extract audio playback engine into `src/audio/audio-engine.js`.
- [ ] Extract shared runtime state into `src/state/app-state.js` if it reduces coupling.
- [ ] Split `styles/main.css` into the planned CSS files.
- [ ] Remove obsolete legacy root asset references after confirming nothing still uses them.
- [ ] Run final manual test pass from `AGENTS.md`.
- [ ] Clean up the refactor map/tasks after all modules are stable.

---

## Completed Notes

- 2026-05-05: Extracted `src/config/constants.js`, `src/config/defaults.js`, `src/config/notes.js`, `src/utils/files.js`, `src/utils/format.js`, `src/utils/html.js`, and `src/utils/math.js`. Updated `src/main.js` imports, `sw.js` cache list, app info fallback/version, README, AGENTS, and refactor map.
- 2026-05-05: Extracted DOM caching into `src/ui/dom.js`, updated `src/main.js` to import it, added it to `sw.js`, and bumped the cache/app fallback version to `0.6.3`.

---

## Current Caveats

- `src/main.js` is still the source of truth for most runtime behavior.
- Most files under `src/` are still placeholders.
- `src/cloud/cloud-sync.js` is a temporary stub; the real old implementation exists in Git history at `HEAD:cloud-sync.js`.
- Root `cloud-sync.js` is already marked as deleted in the index; do not restore or revert that unless explicitly asked.
- Offline behavior depends on `sw.js` listing every imported module.
