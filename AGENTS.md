# AtmosPad — Agent Instructions

Permanent rules for AI/code agents working on AtmosPad.

Keep this file concise. Task-specific instructions belong in the task prompt, not here.

---

## 1. Product direction

AtmosPad is a responsive browser-based app for playing continuous atmospheric music pads.

Preserve the core idea:

- lightweight browser app;
- mobile-first and touch-friendly;
- works well from a URL in the browser;
- can behave as an installable/offline-capable PWA when possible;
- simple, premium, reliable, and focused on pad performance.

Do not turn AtmosPad into a DAW, backend product, framework app, or complex music production suite unless the user explicitly changes the product direction.

---

## 2. Current technical baseline

The project currently uses:

- plain HTML;
- plain CSS;
- plain JavaScript with ES modules;
- browser APIs such as IndexedDB, Service Worker, Cache Storage, File APIs, Wake Lock, and Media Session;
- no framework;
- no build step;
- no backend by default.

This is the current baseline, not a permanent limitation.

If another technology, dependency, backend, build step, or platform seems necessary, first explain the limitation, propose the tradeoffs, and wait for explicit approval unless the task already asks for it.

---

## 3. Instruction priority

Follow instructions in this order:

1. the current task prompt;
2. task-specific plans, checklists, or templates;
3. this `AGENTS.md`;
4. the existing code and current behavior.

Specific task instructions can override this file for that task only.

Do not add temporary rules here, such as branch names, commit/push behavior, one-off validation steps, or task-specific delivery format.

---

## 4. Repository awareness

Before editing or giving implementation instructions:

- inspect the current repository structure;
- inspect the files that are active in the app;
- do not assume architecture from memory;
- do not assume placeholder files contain working logic;
- locate the real implementation before changing behavior.

Useful current areas:

- `index.html` — app shell and startup references;
- `styles/` — CSS;
- `src/` — JavaScript modules;
- `src/main.js` — app wiring/orchestration when logic has not been fully extracted;
- `src/audio/` — playback-related code;
- `src/pads/` — pad package, parsing, config, import/export/update logic;
- `src/storage/` — local persistence;
- `src/ui/` — DOM rendering and UI updates;
- `src/browser/` — browser API integrations;
- `src/i18n/` — app translations;
- `assets/` — icons and app data;
- `sw.js` — service worker and static offline cache.

Use the actual repository as the source of truth.

---

## 5. Editing rules

Make changes small, focused, and easy to review.

Always:

- preserve existing behavior unless the task asks to change it;
- avoid broad rewrites and unrelated refactors;
- avoid changing unrelated UI, styling, storage keys, data formats, or translations;
- keep imports and file paths correct;
- keep the app usable after meaningful changes;
- remove code only when you are confident it is unused;
- keep code understandable for future maintenance.

If a change may affect the general functioning of the app, stop and explain the risk before making the change unless the task explicitly requested it.

Do not implement extra roadmap features while completing a smaller task.

---

## 6. Architecture direction

Prefer clear domain separation without overengineering.

Good direction:

- orchestration stays separate from domain logic;
- UI rendering stays separate from storage and parsing;
- storage modules handle persistence;
- browser modules wrap browser APIs;
- pad modules handle pad package/data rules;
- audio modules handle playback implementation details.

Avoid both extremes:

- one large file with unrelated responsibilities;
- many tiny files with unclear purpose.

---

## 7. User experience

AtmosPad must remain fast, clear, and comfortable during live use.

Prioritize:

- mobile-first layout;
- touch-friendly controls;
- responsive portrait and landscape behavior;
- menus contained within the viewport;
- no accidental clicks behind menus;
- low battery and performance overhead;
- clear status/error messages.

User-facing app text should normally be Portuguese and follow the current translation/i18n system when applicable.

Technical explanations and task prompts may be in English when useful.

---

## 8. Offline/PWA and static assets

The app should work from a browser URL and continue working offline after first load whenever the affected feature supports offline use.

When changing static files, imports, paths, app startup, styles, icons, manifest references, or module names:

- check `index.html`;
- check `sw.js`;
- update the service worker static asset list when needed;
- update the service worker cache name/version when appropriate;
- verify online startup first;
- verify offline startup when offline behavior may be affected.

Do not break local pad usage or core app startup because an online-only feature fails.

---

## 9. Version and app info

When a task changes the app version, release metadata, or visible app info, keep version references consistent.

Check at least:

- `assets/data/app-info.json`;
- `sw.js` cache name/version;
- `index.html` fallback values if visible app info is hardcoded there.

Do not change version numbers unless the task asks for it or the change clearly requires it.

---

## 10. Pad package standards

Pad packages are based on `pad.json` plus audio files and related metadata.

When working with pad import, export, backup, update, or validation:

- preserve the existing package format unless the task asks to change it;
- validate `pad.json`;
- validate supported audio files and package paths;
- do not execute imported package content;
- avoid silently accepting broken packages;
- use clear Portuguese user-facing errors;
- preserve user settings and valid saved data when updating/restoring pads whenever possible.

---

## 11. Dependencies and scope

Do not add dependencies, frameworks, build tools, backend services, or external platforms by default.

A new dependency or service is acceptable only when:

- the task asks for it, or the user approves it after a proposal;
- it solves a real problem;
- it keeps the app maintainable;
- it does not undermine the lightweight browser-first model.

Prefer browser-native APIs and small focused code when practical.

---

## 12. Validation

Validate according to the change.

Consider:

- app starts without console errors;
- affected flow works manually;
- mobile layout remains usable when UI changes are made;
- import/export/package behavior still works when affected;
- service worker/offline behavior still works when cached assets or startup paths change.

If validation cannot be completed, report what was checked and what remains unverified.

---

## 13. Final response

At the end of a task, report:

- changed files;
- concise summary;
- validation performed;
- known limitations or blockers.

Do not claim commit, push, deployment, or release unless the task explicitly requested it and it was actually completed.
