# ATMOSPAD_REFACTOR_MAP

Purpose: guide AI/code agents during the AtmosPad modular refactor.

This file is for AI agents. Keep it concise. Read this before editing the project.

Progress is tracked in `ATMOSPAD_REFACTOR_TASKS.md`. Before continuing the refactor, read that file and pick the first unchecked task.

---

## Current refactor stage

AtmosPad has been moved from a flat vanilla HTML structure toward an ES Modules structure.

The app now loads:

- `index.html`
- `styles/main.css`
- `src/main.js`
- `src/cloud/cloud-sync.js`
- `sw.js`
- `manifest.webmanifest`
- `assets/icons/icon.svg`
- `assets/data/app-info.json`
- `assets/data/cloud-config.json`

Some later-stage files under `src/` and `styles/` are still placeholders.

Implemented modules so far:

- `src/config/constants.js`
- `src/config/defaults.js`
- `src/config/notes.js`
- `src/utils/files.js`
- `src/utils/format.js`
- `src/utils/html.js`
- `src/utils/math.js`
- `src/ui/dom.js`
- `src/ui/toast.js`
- `src/ui/app-info-ui.js`
- `src/browser/connectivity.js`
- `src/browser/wake-lock.js`
- `src/browser/fullscreen.js`
- `src/ui/progress-ui.js`
- `src/storage/indexed-db.js`
- `src/storage/pad-storage.js`
- `src/pads/pad-config.js`
- `src/pads/pad-parser.js`
- `src/pads/pad-loader.js`
- `src/pads/pad-backup.js`
- `src/cloud/cloud-sync.js`
- `src/ui/render-pads.js`
- `src/ui/render-menus.js`
- `src/ui/render-settings.js`
- `src/input/gestures.js`
- `src/state/app-state.js`
- `src/input/events.js`
- `src/audio/audio-engine.js`

Do not assume placeholder files contain implemented logic.

Current main logic still lives mostly in:

- `src/main.js`
- `styles/main.css`

Move code gradually.

---

## Important rules

1. Keep the app working after each change.
2. Move one responsibility at a time.
3. Do not rewrite behavior while moving code unless explicitly asked.
4. Do not delete old working logic unless the new module is already imported and tested.
5. If a target file is a placeholder, find the real logic in `src/main.js` or `styles/main.css`.
6. Update `sw.js` whenever static paths change.
7. Bump `CACHE_NAME` whenever cached assets change.
8. Test online first, then offline.

---

## Current runtime paths

These are the active paths expected by the app:

- CSS: `./styles/main.css`
- Main JS module: `./src/main.js`
- Cloud JS module: `./src/cloud/cloud-sync.js`
- Icon: `./assets/icons/icon.svg`
- App info: `./assets/data/app-info.json`
- Cloud config: `./assets/data/cloud-config.json`
- Manifest: `./manifest.webmanifest`
- Service worker: `./sw.js`

---

## ES Modules status

The app now uses:

```html
<script type="module" src="./src/main.js"></script>
```

`src/main.js` imports cloud sync with:

```js
import { AtmosPadCloudSync } from "./cloud/cloud-sync.js";
```

Do not reintroduce:

```js
window.AtmosPadCloudSync
```

Use the imported class directly:

```js
new AtmosPadCloudSync(...)
AtmosPadCloudSync.padBackupMime
```

---

## Cloud sync module

`src/cloud/cloud-sync.js` now contains the restored Google Drive implementation as an ES Module.

Keep the public class name `AtmosPadCloudSync` and these methods compatible with `src/main.js`:
  - `init`
  - `signIn`
  - `signOut`
  - `listPadBackups`
  - `findPadBackup`
  - `uploadPadBackup`
  - `downloadPadBackup`
  - `deletePadBackup`
  - static `backupFileName`
  - static `padBackupMime`

---

## Current moved files

These files were moved from the old flat structure:

- `styles.css` -> `styles/main.css`
- `app.js` -> `src/main.js`
- `cloud-sync.js` -> `src/cloud/cloud-sync.js`
- `assets/icon.svg` -> `assets/icons/icon.svg`
- `assets/app-info.json` -> `assets/data/app-info.json`
- `assets/cloud-config.json` -> `assets/data/cloud-config.json`

Do not reference the old root paths unless explicitly restoring legacy behavior.

---

## Service worker rules

`sw.js` must cache every static file required offline.

Current cache naming convention:

```js
const CACHE_NAME = "atmospad-static-vX.Y.Z";
```

The cache version should normally match `assets/data/app-info.json`.

Example:

```json
{
  "version": "0.6.1"
}
```

```js
const CACHE_NAME = "atmospad-static-v0.6.1";
```

When cached files change:

1. update `STATIC_ASSETS`
2. update `CACHE_NAME`
3. keep `app-info.json` network-first

The app info path is now:

```js
/assets/data/app-info.json
```

Do not use the old path:

```js
/assets/app-info.json
```

---

## Future release/build script idea

A future script may automate version syncing.

Possible script name:

- `scripts/release.js`
- `scripts/build-release.js`
- `tools/release.py`

Purpose:

1. Read version and updated date from:

```text
assets/data/app-info.json
```

2. Update `sw.js`:

```js
const CACHE_NAME = "atmospad-static-v{version}";
```

3. Optionally update fallback values in `index.html`:

```html
<dd id="appVersion">...</dd>
<dd id="appUpdatedAt">...</dd>
```

4. Optionally update fallback values in `src/main.js`:

```js
const DEFAULT_APP_INFO = {
  version: "...",
  updatedAt: "..."
};
```

Do not implement this script unless explicitly asked.

If implemented, prefer a small deterministic script that only changes version/date/cache values.

---

## Target module map

### `src/config/`

Static app values.

- `constants.js`: fixed constants like DB names, swipe values, URLs, extensions.
- `notes.js`: note list and note aliases.
- `defaults.js`: default global config, pad config, app info.

### `src/state/`

Shared runtime state.

- `app-state.js`: central `state`, runtime maps, timers if needed.

### `src/audio/`

Audio playback logic.

- `audio-engine.js`: play, stop, pause, resume, loop, crossfade, seek, volume.

### `src/storage/`

Local persistence.

- `indexed-db.js`: low-level IndexedDB helpers.
- `pad-storage.js`: save/load pads and settings.

### `src/cloud/`

Cloud sync.

- `cloud-sync.js`: Google Drive auth, upload, download, delete, list backups.

### `src/pads/`

Pad import/export/build logic.

- `pad-loader.js`: import zip/folder/link and load pad files.
- `pad-parser.js`: parse pad manifest, config, audio files, note matching.
- `pad-config.js`: read/apply/save pad config.
- `pad-backup.js`: create/restore backup zip blobs.

### `src/ui/`

DOM and rendering.

- `dom.js`: cache DOM refs.
- `render-pads.js`: render note grid and pad buttons.
- `render-menus.js`: render theme/pad/cloud menus.
- `render-settings.js`: render settings UI.
- `progress-ui.js`: progress bar, time display, seek UI.
- `toast.js`: status/toast messages.
- `app-info-ui.js`: app info load/render.

### `src/input/`

User interaction.

- `gestures.js`: tap, swipe, long press detection.
- `events.js`: event listeners and UI actions.

### `src/browser/`

Browser APIs.

- `fullscreen.js`: fullscreen enter/exit.
- `wake-lock.js`: screen wake lock.
- `connectivity.js`: online/offline UI and events.

### `src/utils/`

Pure helpers.

- `format.js`: time/bytes/string formatting.
- `html.js`: escaping and link helpers.
- `files.js`: file extension/path/name helpers.
- `math.js`: clamp and numeric helpers.

---

## Styles map

Current full CSS is still mostly in:

- `styles/main.css` as ordered `@import`s

Current CSS split:

- `base.css`: reset, root variables, body.
- `layout.css`: app layout and main containers.
- `header.css`: brand, header buttons.
- `menus.css`: theme/settings/cloud menus.
- `pads.css`: pad grid and note buttons.
- `controls.css`: volume/progress/settings controls.
- `utilities.css`: hidden, toast, helpers, responsive extras.

If `main.css` starts using `@import`, add imported CSS files to `sw.js`.

---

## Refactor strategy

Recommended order:

1. Confirm current app runs on GitHub Pages.
2. Keep `src/main.js` working as the source of truth.
3. Extract constants/defaults/notes first.
4. Extract pure utils.
5. Extract DOM cache and UI render functions.
6. Extract browser APIs.
7. Extract audio engine.
8. Extract storage.
9. Extract pad parser/import/export.
10. Restore cloud sync as ES Module.
11. Split CSS only after JS paths are stable.

---

## Editing instruction for AI agents

When asked to modify AtmosPad:

1. Read this file first.
2. Check whether target files are placeholders.
3. If placeholder, locate real logic in `src/main.js` or `styles/main.css`.
4. Move only the needed code.
5. Preserve behavior.
6. Update imports/exports.
7. Update `sw.js` if static paths changed.
8. Report changed files and paths.
