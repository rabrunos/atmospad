# AtmosPad — Agent Instructions

Permanent project rules for AI/code agents working on AtmosPad.

Task-specific instructions belong in the task prompt. Do not add temporary rules here, such as branch names, commit/push behavior, one-off delivery formats, or task-specific implementation details.

---

## 1. Project identity

AtmosPad is a responsive browser-based pad app for playing continuous atmospheric music pads.

Keep the core product direction:

- lightweight app that runs directly in the browser;
- mobile-friendly and touch-first;
- installable/PWA-friendly when possible;
- focused on pads, notes, variations, local import, looping audio, and reliable performance;
- simple, premium, responsive, and dependable.

Do not turn AtmosPad into a DAW, backend product, framework app, or complex music production suite unless the user explicitly changes the product direction.

---

## 2. Current technical baseline

The project currently uses:

- plain HTML;
- plain CSS;
- plain JavaScript with ES modules;
- browser APIs such as IndexedDB, Service Worker, Cache Storage, File APIs, Wake Lock, Media Session, and optional cloud/OAuth APIs;
- no framework;
- no build step;
- no backend by default.

This is the current baseline, not a permanent technical prison.

If a limitation appears and another tool, dependency, framework, backend, or platform could solve it better:

1. explain the limitation;
2. propose the option and tradeoffs;
3. do not implement the architectural change unless the user explicitly approves or the task explicitly asks for it.

---

## 3. Instruction priority

When working on a task, follow instructions in this order:

1. the current user/task prompt;
2. any task-specific plan, checklist, or template provided for that task;
3. this `AGENTS.md`;
4. the existing project code and behavior.

If instructions conflict, the more specific task instruction wins for that task only.

Do not convert task-specific requirements into permanent rules unless explicitly asked.

---

## 4. Repository awareness

Before making implementation decisions:

- inspect the current repository structure;
- inspect the files that are actually active in the app;
- do not assume architecture from memory;
- do not assume placeholder files contain working logic;
- locate the real implementation before moving or editing behavior.

Expected project areas may include:

- `index.html` for the app shell;
- `styles/` for CSS;
- `src/` for JavaScript modules;
- `src/main.js` for app wiring/orchestration;
- `src/audio/` for playback and looping;
- `src/pads/` for pad import, parsing, config, export, and update logic;
- `src/storage/` for local persistence;
- `src/ui/` for DOM rendering and UI updates;
- `src/cloud/` for optional cloud sync;
- `assets/` for icons and app data;
- `sw.js` for service worker/offline caching.

Use the actual current repository as the source of truth.

---

## 5. Editing rules

Make changes that are small, focused, and easy to review.

Always:

- keep the app working after meaningful changes;
- preserve existing behavior unless the task asks to change it;
- change one responsibility at a time when possible;
- avoid broad rewrites;
- avoid unrelated refactors;
- avoid moving unrelated code;
- avoid changing storage keys, data formats, UI text, or styling unrelated to the task;
- keep imports and file paths correct;
- remove dead code only when you are sure it is unused;
- keep code understandable for future agents.

Do not implement extra roadmap features while completing a smaller task.

---

## 6. Architecture direction

Prefer clear domain separation without overengineering.

Good module boundaries:

- playback actions decide what should play;
- audio engine decides how audio is played;
- pad modules handle pad data, package parsing, import/export, updates, and config;
- storage modules handle IndexedDB/local persistence;
- UI modules render and update the DOM;
- browser modules wrap browser APIs such as Wake Lock, Media Session, connectivity, storage persistence, and fullscreen;
- cloud modules remain optional and isolated.

Avoid both extremes:

- one huge file containing unrelated responsibilities;
- many tiny files with unclear purpose.

---

## 7. User experience rules

AtmosPad must remain fast, clear, and comfortable during live use.

Preserve these principles:

- mobile-first;
- touch-friendly controls;
- responsive portrait and landscape layouts;
- main pad screen should avoid unnecessary scrolling;
- menus should stay within the viewport and use internal scrolling when needed;
- interactions should not accidentally trigger controls behind menus;
- performance and battery use matter;
- avoid unnecessary animations, timers, polling, and heavy rendering.

User-facing app text should normally be Portuguese unless the task asks otherwise.

Technical explanations, code comments, and generated task prompts may be in English when useful.

---

## 8. Audio and pad behavior

Do not break core pad performance.

Protect these flows:

- tap a note;
- stop/pause/resume;
- switch notes;
- switch variations;
- loop audio;
- preserve expected fade/crossfade behavior;
- import local pad packages;
- load saved local pads;
- keep local pads usable offline when possible.

When changing audio logic, be careful with:

- clicks/pops;
- loop timing;
- fade timing;
- resource cleanup;
- object URL leaks;
- mobile browser limitations.

---

## 9. Pad packages and imported content

Pad package handling must be safe and predictable.

When working with import/export/update/backup:

- validate `pad.json`;
- validate audio files and supported extensions;
- reject or ignore unsafe paths inside packages;
- do not execute imported content;
- avoid silently accepting broken packages;
- show clear Portuguese user-facing errors;
- preserve existing user settings and valid saved variations when updating pads whenever possible.

---

## 10. Storage, offline, and PWA

Local use and offline reliability are important.

When static assets, imports, file paths, or app startup files change:

- update `sw.js` cache entries as needed;
- update cache version when appropriate;
- keep the app able to start after first load when offline behavior is affected;
- keep `assets/data/app-info.json` consistent when version/app-info changes are part of the task.

Cloud sync, external link import, and login features may require internet. Local pads and core playback should not depend on cloud login.

---

## 11. Cloud sync

Cloud sync is optional backup/restore functionality.

When working on cloud features:

- keep the app usable without login;
- request minimal permissions;
- keep cloud state clear to the user;
- handle upload/download/delete failures clearly;
- do not make cloud sync a runtime dependency for local playback.

Google Drive is the preferred cloud target unless the task says otherwise.

---

## 12. Dependencies and external services

Do not add dependencies, frameworks, build tools, backend services, or external platforms by default.

A new dependency or service is acceptable only when:

- the task explicitly asks for it, or the user approves it after a proposal;
- it solves a real problem;
- it keeps the app maintainable;
- it does not undermine the lightweight browser-first model.

Prefer browser-native APIs and small focused code when practical.

---

## 13. Security and privacy

Keep user data and imported content safe.

Rules:

- do not execute content imported from pad packages;
- avoid unsafe file paths from ZIP/package contents;
- request browser permissions only when needed;
- explain permission failures clearly;
- keep microphone-based features local if implemented;
- do not record or store microphone audio unless explicitly requested;
- use minimal OAuth/cloud permissions.

---

## 14. Validation

Use validation appropriate to the task.

At minimum, consider:

- app starts without console errors;
- affected flow works manually;
- existing pad playback still works when relevant;
- import/export/update flows still work when relevant;
- mobile layout remains usable when UI changes are made;
- service worker/offline behavior is checked when cached assets or startup paths change.

If a validation step cannot be completed, report what was checked and what remains unverified.

---

## 15. Final response

At the end of a task, report only useful information:

- changed files;
- concise summary;
- validation performed;
- known limitations or blockers.

Do not claim commit, push, deployment, or release unless the task explicitly requested it and it was actually completed.
