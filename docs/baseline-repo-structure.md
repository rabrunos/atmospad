# AtmosPad — Baseline Repo Structure

**Verification date:** 2026-05-06
**Checklist item:** Verify current repo structure (index.html, sw.js, src/, assets/) — EPIC-00

## Purpose

Documents the current file tree as a safe baseline before later refactor or feature work. Records only what was verified in this task. Startup import validation, service worker cache path validation, and smoke testing are tracked as separate EPIC-00 checklist items.

---

## Top-level files

| File | Role |
|---|---|
| `index.html` | App shell |
| `sw.js` | Service worker / static offline cache |
| `manifest.webmanifest` | PWA manifest |
| `AGENTS.md` | Agent/task instructions |
| `README.md` | Project overview (simplified; not complete architecture docs) |
| `CONTRIBUTING.md` | Contribution guidelines |
| `LICENSE` | License |
| `.gitignore` | Git ignore rules |

---

## App shell — `index.html`

Entry page for the browser app. References verified at inspection time:

- CSS: `./styles/main.css`
- Icon: `./assets/icons/icon.svg`
- Manifest: `./manifest.webmanifest`
- Service worker registration: `./sw.js` (inline script)
- JS entrypoint: `./src/main.js` (ES module)

App-info fallback values hardcoded in HTML: version `0.7.6`, updated `2026-05-06`.

---

## CSS — `styles/`

`styles/main.css` is the single CSS entry point loaded by `index.html`. It imports all partials:

```
styles/
  main.css         — entry, imports partials below
  base.css
  layout.css
  header.css
  menus.css
  controls.css
  pads.css
  utilities.css
```

---

## JS modules — `src/`

`src/main.js` is the app entrypoint (loaded as an ES module from `index.html`).

Module areas by directory:

| Area | Directory | Responsibility |
|---|---|---|
| Entrypoint / orchestration | `src/main.js` | App wiring |
| Audio | `src/audio/` | Playback |
| Browser APIs | `src/browser/` | Connectivity, fullscreen, media session, wake lock |
| Cloud | `src/cloud/` | Google Drive sync (real implementation, not a stub) |
| Config | `src/config/` | Constants, defaults, note definitions |
| i18n | `src/i18n/` | Translation system; `pt-BR` and `en` |
| Input | `src/input/` | Event handling, gesture recognition |
| Pads | `src/pads/` | Pad package parsing, loading, config, backup |
| State | `src/state/` | App state |
| Storage | `src/storage/` | IndexedDB persistence |
| UI | `src/ui/` | DOM rendering, menus, settings, toast, progress |
| Utils | `src/utils/` | File, format, HTML, math helpers |

Full file list at inspection time:

```
src/
  main.js
  audio/
    audio-engine.js
  browser/
    connectivity.js
    fullscreen.js
    media-session.js
    wake-lock.js
  cloud/
    cloud-manager.js
    cloud-sync.js
  config/
    constants.js
    defaults.js
    notes.js
  i18n/
    index.js
    translations/
      en.js
      pt-BR.js
  input/
    events.js
    gestures.js
  pads/
    pad-backup.js
    pad-config.js
    pad-loader.js
    pad-parser.js
  state/
    app-state.js
  storage/
    indexed-db.js
    pad-storage.js
  ui/
    app-info-ui.js
    dom.js
    localized-ui.js
    menu-controller.js
    progress-ui.js
    render-menus.js
    render-pads.js
    render-settings.js
    toast.js
  utils/
    files.js
    format.js
    html.js
    math.js
```

---

## Static assets — `assets/`

```
assets/
  audio/            — empty (placeholder; pad audio is loaded from IndexedDB, not bundled)
  data/
    app-info.json   — version metadata (version: 0.7.6, updatedAt: 2026-05-06)
    cloud-config.json — cloud/Google OAuth config
  icons/
    icon.svg        — primary app icon (referenced by index.html and manifest)
    icon.png        — raster fallback
```

---

## PWA / service worker — `sw.js`

- Cache name: `atmospad-static-v0.7.6`
- Caches all CSS partials, all `src/` JS modules, manifest, icon, `app-info.json`, and `cloud-config.json`.
- Whether every cached path resolves to an actual file is tracked under a separate EPIC-00 checklist item (Verify service worker static asset paths).

---

## Notes

- `README.md` has a simplified structure section and should not be treated as complete or current architecture documentation.
- The `assets/audio/` directory is empty by design; pad audio blobs are stored in IndexedDB, not shipped with the repo.
- Cloud sync (`src/cloud/`) is a real Google Drive implementation, not a placeholder stub.
- Startup import chain validation is tracked as a separate EPIC-00 checklist item.
