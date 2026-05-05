# AGENTS.md

## Language

Always respond in Portuguese (pt-BR), regardless of the language used in the prompt.

AtmosPad is a lightweight static browser app for continuous atmospheric pads.
It runs on GitHub Pages. No backend, no build step, no heavy frameworks required.

## Stack

- Plain HTML, CSS, JavaScript (ES modules)
- IndexedDB for local pad storage
- Google Drive (via REST API) for cloud backup
- Service Worker for offline support

## Rules

- No audio files committed to the repository. Users import their own pad packages (ZIP or folder).
- No required build step. Files are served as-is.
- No heavy dependencies. Keep the app lightweight and mobile-friendly.
- Keep the app responsive. Prefer CSS for appearance, layout, and animations. Use JavaScript for real logic only: audio, import, storage, gestures, cloud sync, browser APIs, and state.
- Do not commit unless explicitly asked.

## Architecture

```
index.html          app shell
sw.js               service worker (cache-first)
src/
  main.js           composition layer — wires up all modules, owns pad/config/playback logic
  state/            reactive state object
  config/           constants, defaults, note definitions
  audio/            audio engine (crossfade, loop, playback)
  pads/             pad parsing, loading, backup, config normalization
  storage/          IndexedDB wrapper and CRUD
  cloud/            Google Drive integration (cloud-sync.js) + orchestration (cloud-manager.js)
  input/            DOM events and touch/pointer gestures
  ui/               DOM cache, rendering functions, toast, progress, menus, settings
  browser/          Wake Lock, fullscreen, connectivity, Media Session
  utils/            math, format, files, html escaping
styles/             modular CSS (main.css imports all)
assets/             icons, app-info.json, cloud-config.json
```

### Key modules

| File | Responsibility |
|------|---------------|
| `src/main.js` | App bootstrap, pad CRUD, playback, config application |
| `src/cloud/cloud-manager.js` | Cloud state, upload/download/delete operations |
| `src/ui/menu-controller.js` | Pad menu UI state, click routing, theme menu rendering |
| `src/browser/media-session.js` | Media Session API setup and metadata updates |
| `src/audio/audio-engine.js` | Audio element management, crossfading, loop/note-switch fade |
| `src/cloud/cloud-sync.js` | Google Drive OAuth and API calls |

### Planned future domains (not yet started)

Cloud sync, MIDI, lyrics, and audio improvements should each get dedicated modules when the time comes. Keep modules organized by responsibility, not by file count.

## Pad package format

A pad is a ZIP or folder containing:
- `pad.json` — name, creator, version, updatedAt, updateUrl
- `config.json` — optional per-pad defaults
- `audio/` — files named `Note-VariationIndex-VariationName.ext` (e.g. `A#-2-Grave.mp3`)

Supported extensions: mp3, ogg, wav, flac, m4a, aac, opus, webm.

Note names follow standard chromatic notation. Aliases (including Portuguese names) are resolved in `src/config/notes.js` and `src/pads/pad-parser.js`.
