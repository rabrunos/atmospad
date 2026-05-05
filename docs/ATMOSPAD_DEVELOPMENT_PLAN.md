# AtmosPad Development Plan

Version: 2026-05-05  
Language: English  
Purpose: guide AI/code operators through a realistic, low-risk development path for AtmosPad.

---

## AI Reading Index

Read this index first. Do not read the whole document unless the selected task requires it.

### Fast routing

| Need | Read section |
|---|---|
| Project constraints | [1. Project Rules](#1-project-rules) |
| Current architecture | [2. Current Architecture Snapshot](#2-current-architecture-snapshot) |
| How to choose the next task | [3. Operator Workflow](#3-operator-workflow) |
| Roadmap order | [4. Roadmap Overview](#4-roadmap-overview) |
| Safe testing before/after edits | [5. Release Gates and Test Matrix](#5-release-gates-and-test-matrix) |
| Import/link/ZIP work | [Phase 2](#phase-2-package-safety-and-import-ux) |
| Storage/export work | [Phase 3](#phase-3-storage-visibility-and-local-autonomy), [Phase 4](#phase-4-local-backup-export) |
| updateUrl work | [Phase 5](#phase-5-pad-updates-through-updateurl) |
| PWA/offline/media/wake lock | [Phase 6](#phase-6-pwa-offline-and-browser-integration-polish) |
| Modularization/refactor | [Phase 7](#phase-7-incremental-modularization) |
| Google Drive sync | [Phase 8](#phase-8-google-drive-sync-with-audio) |
| Audio engine/performance | [Phase 9](#phase-9-audio-engine-and-performance-upgrade) |
| MIDI/tuner/music tools | [Phase 10](#phase-10-midi-and-performance-control), [Phase 11](#phase-11-instrument-tuner), [Phase 12](#phase-12-lyrics-chords-and-repertoire) |
| Long-term product ideas | [Phase 13](#phase-13-pad-package-editor-catalog-and-native-app-future) |
| What each original idea became | [6. Original Ideas to Roadmap Mapping](#6-original-ideas-to-roadmap-mapping) |

### Priority rule

Work from the task list, not from this plan directly. The task list is the execution queue. This plan explains intent, dependencies, acceptance criteria, and technical constraints.

---

## 1. Project Rules

AtmosPad is a simple, premium, responsive pad player for the browser. It must stay lightweight and usable directly from GitHub Pages or another static host.

### Hard constraints

- Keep the app static: no backend by default.
- Keep plain HTML, plain CSS, and plain JavaScript.
- Keep ES modules when the current app uses them.
- Avoid frameworks and build steps unless a future task explicitly changes that decision.
- Prefer browser APIs already aligned with the app: IndexedDB, Service Worker, Cache Storage, File APIs, Wake Lock, Media Session, Web Audio, Web MIDI, microphone APIs.
- User-facing app text should normally stay in Portuguese.
- Do not turn the app into a DAW.
- Do not introduce heavy dependencies for small problems.
- Every phase must leave the app usable after implementation.
- Prefer small, reviewable commits over large rewrites.

### Release philosophy

Each completed phase should improve the real app even if future phases never happen. Avoid features that only become useful after several later features are complete.

### Dependency rule

Do not start a phase that depends on an unfinished lower-level capability. Example: do not implement `updateUrl` replacement before package validation and import safety are solid.

### Refactor rule

Refactor only enough to support the task being implemented. When extracting modules, preserve behavior first. Functional changes and file moves should be separate whenever possible.

---

## 2. Current Architecture Snapshot

Use the repository as the source of truth before each implementation task. At the time this plan was prepared, the project direction is:

```text
index.html                main app shell
styles/main.css           main CSS after the first move from old styles.css
src/main.js               main app orchestration and most app logic
src/cloud/cloud-sync.js   cloud sync module/stub/implementation area
assets/icons/             app icons
assets/data/              app-info.json and cloud-config.json
sw.js                     static/offline cache service worker
manifest.webmanifest      PWA metadata
```

Expected long-term module areas:

```text
src/config/     constants, defaults, notes
src/state/      runtime app state
src/audio/      playback engine
src/storage/    IndexedDB/local persistence
src/cloud/      Google Drive sync
src/pads/       pad parsing, import, export, updateUrl
src/ui/         DOM references and render functions
src/input/      gestures and event wiring
src/browser/    service integrations: wake lock, media session, connectivity
src/utils/      pure helpers
```

### Current technical assumptions to verify before editing

Before modifying code, the IDE operator should inspect the current repository and verify:

- whether `src/main.js` is already a real ES module;
- whether `src/cloud/cloud-sync.js` is a stub or full Google Drive implementation;
- exact paths in `index.html`, `sw.js`, and `assets/data/app-info.json`;
- whether CSS is still single-file or already split;
- whether JSZip is loaded dynamically or bundled through a script tag;
- whether existing functions already cover the requested task.

---

## 3. Operator Workflow

The prompt generator should follow this workflow every time:

1. Read `ATMOSPAD_DEVELOPMENT_TASKS.md`.
2. Pick the first unchecked task, unless the user explicitly asks for another task.
3. Read this plan's index.
4. Read only the relevant phase section and shared sections.
5. Inspect the current GitHub repository before final implementation instructions.
6. Generate one focused IDE prompt.
7. Keep the task small enough to complete and test in one pass.
8. Include acceptance criteria and manual tests in the generated prompt.

### Task sizing

A good operator task should usually touch one domain:

- import/link;
- validation;
- storage;
- backup/export;
- PWA/offline;
- refactor extraction;
- cloud sync;
- audio engine;
- MIDI/tuner/repertoire.

Avoid prompts like "implement all storage and backup features". Split them.

### Completion marker

After the IDE operator finishes, it should mark the exact task as completed in the task file only if:

- the implementation is committed or clearly applied;
- the app starts;
- the task-specific acceptance criteria pass;
- no unrelated rewrite was introduced.

---

## 4. Roadmap Overview

The order below is designed to maximize usable progress and minimize blocking risk. Easier, safer, and immediately useful improvements come first. Harder, riskier, or more experimental features come later.

| Phase | Difficulty | Main goal | Why this order |
|---|---:|---|---|
| 0 | Low | Baseline safety | Prevent regressions before feature work. |
| 1 | Low | App polish and small reliability wins | Improves daily use without deep architecture risk. |
| 2 | Low-Medium | Package safety and import UX | All future pad features rely on safe import. |
| 3 | Medium | Storage visibility and persistence safety | Users need confidence before larger pad libraries. |
| 4 | Medium | Local backup export | Gives backup/restore without cloud dependency. |
| 5 | Medium | `updateUrl` updates | Reuses validation, import, and backup logic. |
| 6 | Medium | PWA/offline/browser polish | Makes the current browser app more dependable. |
| 7 | Medium-High | Incremental modularization | Reduces cost before cloud/audio/MIDI complexity. |
| 8 | High | Google Drive sync with audio | External auth, large blobs, conflict states. |
| 9 | High | Audio engine and performance | Risky because playback is the core experience. |
| 10 | High | MIDI and performance control | Requires hardware/browser testing. |
| 11 | High | Instrument tuner | Microphone/DSP and noisy environment handling. |
| 12 | High | Lyrics/chords/repertoire | New product surface and data model. |
| 13 | Very High | Editor/catalog/native app | Product/ecosystem scope, not needed for core web app. |

---

## 5. Release Gates and Test Matrix

### Minimum smoke test after every task

- App loads with no console error.
- Main pad grid renders.
- Imported/local pads still appear.
- Tapping a note starts/stops playback.
- Variation switching still works.
- Volume/progress controls still work.
- Settings/menu interactions still open and close.
- Offline banner/connectivity state does not break app startup.
- Service worker does not cache wrong paths after path changes.

### Mobile-first manual checks

Prioritize real phones or browser device emulation:

- Android Chrome portrait.
- Android Chrome landscape.
- iOS Safari portrait if available.
- PWA installed mode if available.
- Locked-screen/media notification behavior when audio is playing.

### Import/package test set

Keep or create small test packages:

```text
valid-pad.zip
missing-pad-json.zip
invalid-pad-json.zip
duplicate-note-variation.zip
unsupported-audio-extension.zip
large-pad.zip
nested-valid-pad.zip
```

### Storage test set

- Import one small pad.
- Import multiple pads.
- Delete one pad.
- Clear all local pads only after confirmation.
- Reload immediately after changing a variation.
- Verify persistent storage request result if supported.

### Offline test set

- Load app online once.
- Import a local pad.
- Go offline.
- Reload.
- Play local pad.
- Confirm link import and cloud actions fail clearly while offline.

---

## Phase 0. Baseline Safety and Repo Alignment

Goal: create a safe starting point for every later task.

### Scope

- Confirm current file paths.
- Confirm whether cloud sync is a real implementation or a temporary ES module stub.
- Confirm app version and service worker cache version.
- Document a minimal manual smoke test.
- Avoid behavior changes.

### Technical notes

- Check `index.html` script and CSS paths.
- Check `sw.js` `STATIC_ASSETS` includes moved paths.
- Check `assets/data/app-info.json` is the current app info path.
- Check whether references to old root files still exist.

### Acceptance criteria

- Current architecture is known before edits.
- App can still run normally.
- No feature code is changed in this phase unless fixing broken paths.

---

## Phase 1. Small Reliability and UI Polish

Goal: improve the existing user experience with low-risk, immediately useful changes.

### Recommended order

1. Localization review.
2. Basic accessibility pass.
3. Volume/mute clarity.
4. Media Session metadata polish.
5. Wake Lock messaging and edge tests.
6. Layout/menu touch target refinements.

### Technical notes

- Keep strings in the existing localization system where possible.
- Do not hardcode new Portuguese text directly into unrelated JS if a translation map exists.
- Keep the main page no-scroll rule for the pad grid.
- Menus can scroll internally.
- Do not fight browser limitations for Media Session buttons. Play/pause and previous/next are enough if extra actions are not supported.
- The volume slider controls AtmosPad audio only, not system volume.

### Acceptance criteria

- UI remains responsive in portrait and landscape.
- No new heavy animation loop is introduced.
- Controls are clear on mobile touch screens.
- User-facing text is natural Portuguese.

---

## Phase 2. Package Safety and Import UX

Goal: make pad import safer, clearer, and easier before building backup/update/cloud features.

### Recommended order

1. Centralize link normalization.
2. Add Dropbox shared-link conversion.
3. Detect likely Google Drive links and explain limitations.
4. Improve fetch/CORS/offline/error messages.
5. Strengthen package validation.
6. Add package security checks.
7. Add size visibility before/during import when possible.

### Link normalization rules

Create a small helper, for example:

```text
src/pads/link-normalizer.js
```

or keep it near current import code until modularization is ready.

Expected behavior:

- Direct ZIP links stay unchanged.
- Dropbox shared links should be converted to direct download when safe.
- Google Drive links should not be silently converted unless the direct-download/CORS behavior is confirmed.
- Unsupported links should fail with a friendly message.

### Package validation rules

Validate before saving to IndexedDB:

- `pad.json` exists.
- JSON is parseable.
- `name` is a non-empty string.
- `version` is valid enough for comparison or treated as unknown.
- `updatedAt` is parseable or treated as unknown.
- audio files use allowed extensions.
- note names are valid.
- variation position is numeric.
- duplicate note/variation pairs are rejected.
- suspicious ZIP paths are ignored/rejected.
- scripts or unknown executable files are not used.

### Security notes

- Never execute imported package content.
- Normalize ZIP paths.
- Reject path traversal such as `../`.
- Avoid saving unexpected huge content without user feedback.
- Keep audio blobs as data, not code.

### Acceptance criteria

- Valid ZIP import still works.
- Folder import still works if supported.
- Link import gives clearer errors.
- Dropbox common links work when CORS/download allows it.
- Invalid packages fail before saving broken pads.

---

## Phase 3. Storage Visibility and Local Autonomy

Goal: make local browser storage understandable and safer.

### Recommended order

1. Show count of imported pads.
2. Estimate total local AtmosPad storage usage.
3. Estimate per-pad storage usage.
4. Show persistent storage status.
5. Add request persistent storage action.
6. Add clear-all local pads action behind strong confirmation.
7. Warn users that clearing browser data removes local pads.

### Technical notes

- Prefer `navigator.storage.estimate()` for total origin estimate where available.
- Use stored audio blob sizes and metadata where possible for per-pad estimates.
- Add helpers like `formatBytes()` if not already present.
- Persistent storage uses `navigator.storage.persist()` and `navigator.storage.persisted()` when available.
- Keep Google Drive/cloud separate from local storage controls.

### Acceptance criteria

- User can see local storage status without signing in.
- User can request persistent storage when supported.
- Destructive local actions require clear confirmation.
- Deleting local data does not imply deleting cloud backups.

---

## Phase 4. Local Backup Export

Goal: allow manual backup and transfer without Google Drive.

### Recommended order

1. Export one pad as ZIP.
2. Export all pads as a multi-pad backup ZIP.
3. Include configs and saved variations.
4. Include metadata needed to restore.
5. Add clear filename/version/date conventions.
6. Add import compatibility for exported backups if format differs from normal pad packages.

### Package format recommendation

Use ZIP-compatible files. Keep it simple:

```text
single-pad.atmospad.zip
  pad.json
  config.json
  audio-files...

all-pads.atmospad.zip
  backup.json
  pads/<pad-id>/pad.json
  pads/<pad-id>/config.json
  pads/<pad-id>/audio-files...
```

### Technical notes

- Reuse current ZIP library if already loaded.
- Do not add a new ZIP library unless the current one is proven insufficient.
- Export should not require cloud login.
- Keep generated files downloadable through browser APIs.

### Acceptance criteria

- User can export a pad and re-import it.
- User can export all pads and keep a local file.
- Backup includes variations/config, not only audio.
- Export failure messages are clear.

---

## Phase 5. Pad Updates Through updateUrl

Goal: turn `updateUrl` in `pad.json` into a practical update flow.

### Dependencies

- Phase 2 package validation should be complete.
- Phase 4 backup export is strongly recommended before destructive replacement.

### Recommended flow

1. Detect pads with `updateUrl`.
2. Show an update action only when a URL exists.
3. Download candidate package.
4. Validate package using the same import validator.
5. Compare `version` and/or `updatedAt`.
6. Show confirmation before replacement.
7. Preserve compatible user config and saved variations.
8. Replace audio and metadata.
9. Show clear errors on download/CORS/version/package failures.

### Technical notes

- Never replace an existing pad before the new package is fully downloaded and validated.
- Keep a rollback path in memory during replacement.
- If possible, offer/export a backup before update.
- Preserve note variation selections only when the same note/variation still exists.
- Treat missing/invalid version as "unknown", not necessarily fatal.

### Acceptance criteria

- Existing pad continues working if update fails.
- User sees what will change before replacement.
- Config preservation is tested.
- Update uses the same security rules as import.

---

## Phase 6. PWA, Offline, and Browser Integration Polish

Goal: make the current browser app feel reliable as an installable/offline app.

### Recommended order

1. Review manifest and icon paths.
2. Review `sw.js` static assets list.
3. Add app-update detection UX.
4. Add "update app" action if a new service worker waits.
5. Improve cache-busting/version consistency.
6. Verify app-info network-first behavior.
7. Improve offline/online messages.
8. Finalize Media Session metadata/artwork.
9. Finalize Wake Lock visibility edge cases.

### Technical notes

- Static files required for app shell must be cached.
- Local pads are in IndexedDB, not in the service worker cache.
- Cloud, login, and external URL import do not need to work offline.
- The player and local pads must work offline.
- When paths change, update `sw.js` immediately.

### Acceptance criteria

- App loads offline after one online visit.
- Local imported pads play offline.
- New app version can be detected or refreshed clearly.
- No stale broken asset path remains in cache list.

---

## Phase 7. Incremental Modularization

Goal: reduce maintenance cost before larger cloud/audio/MIDI work.

### Recommended order

1. Extract constants/defaults/notes.
2. Extract pure utils.
3. Extract DOM cache and render helpers.
4. Extract browser API helpers.
5. Extract storage helpers.
6. Extract pad parsing/import helpers.
7. Extract playback actions separately from audio engine.
8. Extract cloud actions only after sync API is stable.
9. Split CSS only after JS paths are stable.

### Architecture rule

```text
playback-actions decide what should play.
audio-engine decides how audio actually plays.
```

Examples:

- note click rules, state changes, variation switching, and render calls belong in playback/app actions;
- fades, crossfades, volume, loop timing, audio node cleanup, and object URL cleanup belong in audio engine.

### Technical notes

- Keep `src/main.js` as the entrypoint/orchestrator.
- Move code without changing behavior first.
- Avoid circular imports.
- Prefer modules with clear names over tiny over-engineered files.
- Do not split CSS via `@import` without updating the service worker cache.

### Acceptance criteria

- Each extraction commit leaves the app working.
- No behavior change is hidden inside a refactor task.
- Main file becomes smaller and easier to navigate.
- New modules are named by domain responsibility.

---

## Phase 8. Google Drive Sync with Audio

Goal: provide optional cloud backup/restore without making the app depend on login.

### Dependencies

- Package validation should be solid.
- Local backup/export should exist or at least backup format should be defined.
- Cloud module API should be stable.

### Required sync content

- `pad.json`.
- pad config.
- saved variations.
- audio files.
- metadata.
- version.
- updated date.
- restore data for another device.

### Desired per-pad states

- local only;
- cloud backup exists;
- local newer;
- cloud newer;
- synced;
- upload/download in progress;
- conflict/unknown.

### Technical notes

- Prefer Google Drive `appDataFolder` if viable.
- Use minimal OAuth scopes.
- App must work without login.
- Cloud is backup/restore, not required storage.
- Keep progress visible for large pads.
- Confirm before deleting local pads or cloud backups.
- Handle token/auth/config errors clearly.

### Acceptance criteria

- User can sign in only when cloud is configured.
- User can upload a complete pad backup.
- User can restore on another browser/device.
- User can delete local copy without deleting cloud unless explicitly selected.
- User can delete cloud backup only after confirmation.
- Offline/local app still works with cloud disabled.

---

## Phase 9. Audio Engine and Performance Upgrade

Goal: improve playback quality while protecting the core pad performance experience.

### Recommended order

1. Audit current playback bugs and limitations.
2. Add object URL cleanup if missing.
3. Centralize volume/mute handling.
4. Improve fade/crossfade using existing audio elements if enough.
5. Prototype Web Audio `AudioContext` in isolation.
6. Move to `GainNode` fade automation only after testing.
7. Reduce unnecessary timers.
8. Optimize hidden-page behavior and animations.
9. Prepare future MIDI/effects hooks.

### Technical notes

- Playback reliability beats architectural purity.
- Avoid replacing the whole engine in one task.
- Web Audio unlock policies on mobile require user gesture handling.
- Watch for clicks/pops when switching notes.
- Ensure loops remain stable for long sessions.
- Keep battery/heat in mind.

### Acceptance criteria

- Note switching is at least as reliable as before.
- Fades do not introduce audible artifacts.
- Volume behaves predictably.
- Long sessions do not leak object URLs or timers.
- App remains responsive on mobile.

---

## Phase 10. MIDI and Performance Control

Goal: allow external performance control without disrupting touch-first use.

### Recommended order

1. Detect Web MIDI support.
2. Add opt-in MIDI settings screen.
3. Map MIDI notes to AtmosPad notes.
4. Map controls to play/stop/variation/volume.
5. Save mappings locally.
6. Add basic performance mode feedback.
7. Later: key/scale detection from received MIDI notes.

### Technical notes

- MIDI must be optional and disabled by default.
- Do not show browser permission prompts until user opens/enables MIDI.
- Always preserve normal touch controls.
- Key/scale detection should avoid noisy/incorrect alerts.

### Acceptance criteria

- App works normally without MIDI support.
- User can enable MIDI where supported.
- Basic mappings survive reload.
- MIDI controls do not cause stuck playback.

---

## Phase 11. Instrument Tuner

Goal: add a simple, reliable local tuner without turning AtmosPad into a recording app.

### Recommended order

1. Add tuner entry point/menu tab.
2. Request microphone only when tuner opens.
3. Show note, frequency, and cents.
4. Add chromatic mode.
5. Add A4 calibration setting.
6. Add presets later.
7. Tune smoothing/noise handling.

### Technical notes

- Do not record or save microphone audio.
- Stop microphone stream when tuner closes.
- Keep UI large and readable on mobile.
- Use a lightweight pitch detection approach.
- Avoid heavy dependencies unless the custom implementation is unreliable.

### Acceptance criteria

- Permission flow is clear.
- Microphone stops when tuner closes.
- Display is stable enough for practical tuning.
- App remains lightweight.

---

## Phase 12. Lyrics, Chords, and Repertoire

Goal: expand toward musician workflow while keeping pad playback simple.

### Recommended order

1. Local song model.
2. Associate song with key and pad.
3. Basic setlist ordering.
4. Notes per song.
5. Auto-scroll.
6. Import/export repertoire.
7. Research Holyrics integration.
8. Prototype pairing/sync only after confirming real integration options.

### Technical notes

- Keep this separate from pad package storage.
- Do not block pad playback behind repertoire features.
- Holyrics integration needs real research before implementation.
- Avoid adding network/backend requirements unless explicitly approved.

### Acceptance criteria

- Pad player remains the primary experience.
- Repertoire works locally first.
- Export/import prevents data lock-in.

---

## Phase 13. Pad Package Editor, Catalog, and Native App Future

Goal: define distant product/ecosystem features without blocking the web app.

### Pad package editor

Possible capabilities:

- select audio files;
- preview each file;
- define pad metadata;
- organize variations;
- define global variation names;
- generate `pad.json`;
- export final ZIP.

### Catalog/store

Possible capabilities:

- curated free pads;
- creator list;
- external purchase links;
- official import URLs;
- update feeds.

### Native app

Possible benefits:

- lower latency;
- better storage control;
- stronger audio integration;
- better notifications;
- app store distribution.

### Technical notes

- These are not near-term web app blockers.
- Licensing, copyright, malware/security, and creator rights must be solved before catalog/store.
- Native apps should not be planned until the browser app is stable.

---

## 6. Original Ideas to Roadmap Mapping

| Original idea | Roadmap placement |
|---|---|
| Google Drive sync with audio | Phase 8 |
| Export local backup | Phase 4 |
| Local storage management | Phase 3 |
| `updateUrl` pad updates | Phase 5 |
| Link import improvements | Phase 2 |
| Architecture/modularization | Phase 7, plus small extractions during earlier phases |
| Useful libraries evaluation | Apply before Phase 4, Phase 8, Phase 9, Phase 11 |
| Audio engine upgrade | Phase 9 |
| MIDI future | Phase 10 |
| Instrument tuner | Phase 11 |
| Lyrics/chords/repertoire | Phase 12 |
| Offline/PWA improvements | Phase 6 |
| Persistent media controls | Phase 1 and Phase 6 |
| AtmosPad volume | Phase 1 and Phase 9 |
| Performance and battery | Phase 1, Phase 6, Phase 9 |
| Wake Lock | Phase 1 and Phase 6 |
| Layout and menus | Phase 1 |
| Localization/languages | Phase 1 |
| Accessibility | Phase 1 |
| Versioning/app info | Phase 0 and Phase 6 |
| Pad package validation | Phase 2 |
| `pad.json` enhancements | Phase 2, Phase 5, Phase 13 |
| Store/catalog | Phase 13 |
| Package/link security | Phase 2 |
| Android/iOS app | Phase 13 |

---

## 7. Dependency Notes

### Why import validation comes before cloud, backup, and updateUrl

Backup, cloud restore, and update replacement all depend on trusting package parsing. If validation is weak, every feature that writes pads can persist broken or unsafe data.

### Why local backup comes before updateUrl and cloud

A local export path gives users an escape hatch before destructive replacement or cloud conflict handling. It also defines a reusable package format for cloud sync.

### Why deep audio changes come after storage/import/cloud basics

Audio is the heart of AtmosPad. Large playback rewrites are risky and need stable pad data, clear test packages, and a more modular codebase.

### Why product/ecosystem work is last

Catalog, editor, and native apps are valuable but can expand scope quickly. They should not delay the browser pad player becoming stable, safe, and easy to back up.
