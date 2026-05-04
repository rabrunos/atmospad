# ATMOSPAD_REFACTOR_MAP

Purpose: guide AI/code agents during the AtmosPad modular refactor.

## Current state

AtmosPad started as a simple vanilla HTML app with large root files:

- `index.html`
- `styles.css`
- `app.js`
- `cloud-sync.js`
- `sw.js`
- `manifest.webmanifest`
- `assets/*`

The project is being reorganized to reduce file size, make AI edits cheaper, and split responsibilities.

## Important rule

Most new files are placeholders.

Do not assume placeholder files contain implemented logic.
Move code into them gradually from the current large files.

Prefer small, safe moves.
Do not refactor behavior while moving code unless explicitly asked.
Keep the app working after each step.

## Real moved files

These files are expected to contain the current working implementation after the first move:

- `styles/main.css` ← old `styles.css`
- `src/main.js` ← old `app.js`
- `src/cloud/cloud-sync.js` ← old `cloud-sync.js`
- `assets/icons/icon.svg` ← old `assets/icon.svg`
- `assets/data/app-info.json` ← old `assets/app-info.json`
- `assets/data/cloud-config.json` ← old `assets/cloud-config.json`

## Required path updates

Update references in:

- `index.html`
- `sw.js`
- `src/main.js`
- `src/cloud/cloud-sync.js`

Expected paths:

- CSS: `./styles/main.css`
- main JS: `./src/main.js`
- cloud JS: `./src/cloud/cloud-sync.js`
- icon: `./assets/icons/icon.svg`
- app info: `./assets/data/app-info.json`
- cloud config: `./assets/data/cloud-config.json`

If `src/main.js` is still not modularized, load scripts with `defer`, not `type="module"`:

```html
<script src="./src/cloud/cloud-sync.js" defer></script>
<script src="./src/main.js" defer></script>
```

Use `type="module"` only after imports/exports are implemented.

## Target module map

### `src/config/`

Static app values.

- `constants.js`: fixed constants like DB names, swipe values, URLs, extensions.
- `notes.js`: note list and note aliases.
- `defaults.js`: default global config, pad config, app info.

### `src/state/`

Shared runtime state.

- `app-state.js`: central `state`, global runtime maps, timers if needed.

### `src/audio/`

Audio playback logic.

- `audio-engine.js`: play, stop, pause, resume, loop, crossfade, seek, volume.

### `src/storage/`

Local persistence.

- `indexed-db.js`: low-level IndexedDB open/read/write helpers.
- `pad-storage.js`: save/load pads and settings using storage helpers.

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

### `styles/`

Split CSS later.

- `main.css`: current full CSS first; later imports the files below.
- `base.css`: reset, root variables, body.
- `layout.css`: app layout and main containers.
- `header.css`: brand, header buttons.
- `menus.css`: theme/settings/cloud menus.
- `pads.css`: pad grid and note buttons.
- `controls.css`: volume/progress/settings controls.
- `utilities.css`: hidden, toast, helpers, responsive extras.

## Refactor strategy

1. Keep app working.
2. Move one responsibility at a time.
3. Export/import only when the moved code is ready.
4. Avoid broad rewrites.
5. Update `sw.js` whenever file paths change.
6. Increment service worker cache name after path/cache changes.
7. Test online first, then offline.

## Service worker note

`sw.js` must cache every static file needed offline.

When files are moved or split, update `STATIC_ASSETS` and bump:

```js
const CACHE_NAME = "atmospad-static-vX";
```

## Editing instruction for AI agents

When asked to modify AtmosPad:

1. Read this file first.
2. Check whether target files are placeholders.
3. If placeholder, locate the real logic in `src/main.js` or `styles/main.css`.
4. Move only the needed code.
5. Preserve behavior.
6. Report changed files and paths.
