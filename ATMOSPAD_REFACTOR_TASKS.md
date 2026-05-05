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
- [x] Extract toast/status UI into `src/ui/toast.js`.
- [x] Extract app info load/render into `src/ui/app-info-ui.js`.
- [x] Extract connectivity UI/events into `src/browser/connectivity.js`.
- [x] Extract wake lock behavior into `src/browser/wake-lock.js`.
- [x] Extract fullscreen behavior into `src/browser/fullscreen.js`.
- [x] Extract progress bar UI into `src/ui/progress-ui.js`.
- [x] Extract IndexedDB low-level helpers into `src/storage/indexed-db.js`.
- [x] Extract pad/global settings persistence into `src/storage/pad-storage.js`.
- [x] Extract pad config helpers into `src/pads/pad-config.js`.
- [x] Extract pad parsing helpers into `src/pads/pad-parser.js`.
- [x] Extract ZIP/folder/link import flow into `src/pads/pad-loader.js`.
- [x] Extract cloud backup package create/restore into `src/pads/pad-backup.js`.
- [x] Restore/rewrite real Google Drive sync in `src/cloud/cloud-sync.js` as an ES Module.
- [x] Extract note grid rendering into `src/ui/render-pads.js`.
- [x] Extract theme/cloud/settings menu rendering into `src/ui/render-menus.js` and `src/ui/render-settings.js`.
- [x] Extract gesture detection into `src/input/gestures.js`.
- [x] Extract event binding/actions into `src/input/events.js`.
- [x] Extract audio playback engine into `src/audio/audio-engine.js`.
- [x] Extract shared runtime state into `src/state/app-state.js` if it reduces coupling.
- [x] Split `styles/main.css` into the planned CSS files.
- [x] Remove obsolete legacy root asset references after confirming nothing still uses them.
- [x] Run final manual test pass from `AGENTS.md`.
- [x] Clean up the refactor map/tasks after all modules are stable.

---

## Completed Notes

- 2026-05-05: Extracted `src/config/constants.js`, `src/config/defaults.js`, `src/config/notes.js`, `src/utils/files.js`, `src/utils/format.js`, `src/utils/html.js`, and `src/utils/math.js`. Updated `src/main.js` imports, `sw.js` cache list, app info fallback/version, README, AGENTS, and refactor map.
- 2026-05-05: Extracted DOM caching into `src/ui/dom.js`, updated `src/main.js` to import it, added it to `sw.js`, and bumped the cache/app fallback version to `0.6.3`.
- 2026-05-05: Extracted status/toast, app info, connectivity, wake lock, fullscreen, and progress UI behavior into modules. Updated `src/main.js` orchestration, added the modules to `sw.js`, and bumped the cache/app fallback version to `0.6.4`.
- 2026-05-05: Extracted low-level IndexedDB helpers and pad/global settings persistence into `src/storage/indexed-db.js` and `src/storage/pad-storage.js`. Updated `src/main.js` storage wrappers, added the modules to `sw.js`, and bumped the cache/app fallback version to `0.6.5`.
- 2026-05-05: Extracted pad/global config normalization and variation helpers into `src/pads/pad-config.js`. Updated `src/main.js` to reuse the helpers, added the module to `sw.js`, and bumped the cache/app fallback version to `0.6.6`.
- 2026-05-05: Extracted pad manifest/audio filename parsing and entry-to-pad building into `src/pads/pad-parser.js`. Updated `src/main.js` imports, added the module to `sw.js`, and bumped the cache/app fallback version to `0.6.7`.
- 2026-05-05: Extracted ZIP, folder, and link pad import flow into `src/pads/pad-loader.js`, including shared JSZip loading. Updated `src/main.js` to delegate imports, added the module to `sw.js`, and bumped the cache/app fallback version to `0.6.8`.
- 2026-05-05: Extracted cloud backup ZIP package creation and restore parsing into `src/pads/pad-backup.js`. Updated `src/main.js` cloud backup wrappers, added the module to `sw.js`, and bumped the cache/app fallback version to `0.6.9`.
- 2026-05-05: Restored the Google Drive sync implementation in `src/cloud/cloud-sync.js` as an ES Module without reintroducing `window.AtmosPadCloudSync`. Updated config path messaging and bumped the cache/app fallback version to `0.7.0`.
- 2026-05-05: Extracted note grid creation and render updates into `src/ui/render-pads.js`. Kept gesture/event handling in `src/main.js`, added the module to `sw.js`, and bumped the cache/app fallback version to `0.7.1`.
- 2026-05-05: Extracted theme/cloud menu rendering to `src/ui/render-menus.js`, settings/cloud profile UI helpers to `src/ui/render-settings.js`, gesture detection to `src/input/gestures.js`, and shared initial runtime state to `src/state/app-state.js`. Added the modules to `sw.js` and bumped the cache/app fallback version to `0.7.2`.
- 2026-05-05: Extracted event binding into `src/input/events.js` and the audio playback engine into `src/audio/audio-engine.js`. Updated `src/main.js` to compose both modules, added them to `sw.js`, and bumped the cache/app fallback version to `0.7.3`.
- 2026-05-05: Split `styles/main.css` into `styles/base.css`, `styles/layout.css`, `styles/header.css`, `styles/menus.css`, `styles/controls.css`, `styles/pads.css`, and `styles/utilities.css` using ordered `@import`s. Added all CSS files to `sw.js` and bumped the cache/app fallback version to `0.7.4`.
- 2026-05-05: Removed unused legacy root assets `assets/icon.svg`, `assets/app-info.json`, and `assets/cloud-config.json` after confirming active references use `assets/icons/` and `assets/data/`.
- 2026-05-05: Ran the final manual validation pass with a temporary local WAV/ZIP pad outside the repo. Covered local server load, ZIP import, folder import, note playback, pause/resume, stop, variation swipe, volume, progress/seek, loop fade, and mobile portrait/landscape layout.
- 2026-05-05: Cleaned this task list and `ATMOSPAD_REFACTOR_MAP.md` so they describe the completed module split instead of the old placeholder-stage refactor.

---

## Final State

- The planned refactor tasks are complete.
- `src/main.js` now acts as the app orchestrator while feature responsibilities live in ES modules under `src/`.
- `styles/main.css` is the ordered CSS entrypoint and imports the split style files.
- Legacy root `cloud-sync.js` has been removed; do not restore it unless explicitly asked.
- Offline behavior depends on `sw.js` listing every imported module.
