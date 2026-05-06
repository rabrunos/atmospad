# AtmosPad Development Tasks

Use this file as the execution checklist. Mark items only after implementation and testing.

---

## Phase 0 — Baseline

- [ ] P0.1 — Verify current repo structure
- [ ] P0.2 — Verify app startup paths
- [ ] P0.3 — Verify service worker asset paths
- [ ] P0.4 — Verify app-info path/version
- [ ] P0.5 — Run baseline smoke test

## Phase 1 — Small reliability and UI polish

- [ ] P1.1 — Review localization strings
- [ ] P1.2 — Add missing accessibility labels
- [ ] P1.3 — Improve focus states
- [ ] P1.4 — Clarify volume UI
- [ ] P1.5 — Add/verify mute action
- [ ] P1.6 — Improve Media Session metadata
- [ ] P1.7 — Test Media Session controls
- [ ] P1.8 — Improve Wake Lock unsupported message
- [ ] P1.9 — Fix Wake Lock opt-out during playback
- [ ] P1.10 — Test Wake Lock edge cases
- [ ] P1.11 — Refine menu touch targets
- [ ] P1.12 — Test portrait/landscape layout

## Phase 2 — Package safety and import UX

- [ ] P2.1 — Create link normalization helper
- [ ] P2.2 — Add Dropbox link conversion
- [ ] P2.3 — Detect Google Drive link limitations
- [ ] P2.4 — Improve offline link-import message
- [ ] P2.5 — Improve CORS/download errors
- [ ] P2.6 — Validate required pad.json fields
- [ ] P2.7 — Validate version/updatedAt fields
- [ ] P2.8 — Validate note names
- [ ] P2.9 — Validate variation positions
- [ ] P2.10 — Reject duplicate note variations
- [ ] P2.11 — Reject unsafe ZIP paths
- [ ] P2.12 — Ignore/reject executable package files
- [ ] P2.13 — Show package size when possible
- [ ] P2.14 — Test invalid package cases

## Phase 3 — Storage visibility and local autonomy

- [ ] P3.1 — Show imported pad count
- [ ] P3.2 — Show total storage estimate
- [ ] P3.3 — Show per-pad size estimate
- [ ] P3.4 — Show persistent storage status
- [ ] P3.5 — Add request persistent storage action
- [ ] P3.6 — Add browser-data warning
- [ ] P3.7 — Add clear-all local pads action
- [ ] P3.8 — Test destructive confirmations

## Phase 4 — Local backup export

- [ ] P4.1 — Define backup ZIP format
- [ ] P4.2 — Export one pad
- [ ] P4.3 — Re-import exported pad
- [ ] P4.4 — Include pad config
- [ ] P4.5 — Include saved variations
- [ ] P4.6 — Export all pads
- [ ] P4.7 — Re-import all-pads backup
- [ ] P4.8 — Add export error handling

## Phase 5 — updateUrl pad updates

- [ ] P5.1 — Detect updateUrl per pad
- [ ] P5.2 — Add update action UI
- [ ] P5.3 — Download update candidate
- [ ] P5.4 — Validate update candidate
- [ ] P5.5 — Compare version/updatedAt
- [ ] P5.6 — Confirm before replacement
- [ ] P5.7 — Preserve compatible config
- [ ] P5.8 — Preserve compatible variations
- [ ] P5.9 — Replace pad atomically
- [ ] P5.10 — Test failed update rollback

## Phase 6 — PWA, offline, and browser integration

- [ ] P6.1 — Review manifest fields
- [ ] P6.2 — Review icon/maskable paths
- [ ] P6.3 — Review service worker cache list
- [ ] P6.4 — Add app update detection
- [ ] P6.5 — Add update app action
- [ ] P6.6 — Align cache version with app-info
- [ ] P6.7 — Keep app-info network-first
- [ ] P6.8 — Test offline reload
- [ ] P6.9 — Test local pad playback offline
- [ ] P6.10 — Test installed PWA mode

## Phase 7 — Incremental modularization

- [ ] P7.1 — Extract constants/defaults/notes
- [ ] P7.2 — Extract pure utilities
- [ ] P7.3 — Extract DOM references
- [ ] P7.4 — Extract toast/status UI
- [ ] P7.5 — Extract pad grid rendering
- [ ] P7.6 — Extract menu rendering
- [ ] P7.7 — Extract browser connectivity
- [ ] P7.8 — Extract Wake Lock helper
- [ ] P7.9 — Extract Media Session helper
- [ ] P7.10 — Extract IndexedDB helpers
- [ ] P7.11 — Extract pad storage helpers
- [ ] P7.12 — Extract pad parser
- [ ] P7.13 — Extract pad import actions
- [ ] P7.14 — Extract playback actions
- [ ] P7.15 — Split CSS after JS stability

## Phase 8 — Google Drive sync with audio

- [ ] P8.1 — Verify OAuth config flow
- [ ] P8.2 — Restore cloud sync as ES module
- [ ] P8.3 — Use minimal Drive scopes
- [ ] P8.4 — Create complete pad backup payload
- [ ] P8.5 — Upload pad backup
- [ ] P8.6 — Download pad backup
- [ ] P8.7 — Restore pad from cloud
- [ ] P8.8 — Delete cloud backup with confirmation
- [ ] P8.9 — Show per-pad cloud status
- [ ] P8.10 — Show upload/download progress
- [ ] P8.11 — Handle local/cloud conflicts
- [ ] P8.12 — Test without login
- [ ] P8.13 — Test across devices/browsers

## Phase 9 — Audio engine and performance

- [ ] P9.1 — Audit current audio engine
- [ ] P9.2 — Fix object URL cleanup
- [ ] P9.3 — Centralize volume/mute logic
- [ ] P9.4 — Improve current fade behavior
- [ ] P9.5 — Prototype AudioContext path
- [ ] P9.6 — Add GainNode volume/fade
- [ ] P9.7 — Improve crossfade on note switch
- [ ] P9.8 — Reduce unnecessary timers
- [ ] P9.9 — Pause hidden-page animations
- [ ] P9.10 — Test long playback session
- [ ] P9.11 — Test mobile battery/performance

## Phase 10 — MIDI and performance control

- [ ] P10.1 — Detect Web MIDI support
- [ ] P10.2 — Add MIDI opt-in UI
- [ ] P10.3 — Map MIDI notes to pad notes
- [ ] P10.4 — Map MIDI controls to variations
- [ ] P10.5 — Map MIDI volume/fade control
- [ ] P10.6 — Save MIDI mappings
- [ ] P10.7 — Add basic MIDI performance feedback
- [ ] P10.8 — Prototype key/scale detection
- [ ] P10.9 — Test with real controller

## Phase 11 — Instrument tuner

- [ ] P11.1 — Add tuner entry point
- [ ] P11.2 — Request microphone on tuner open
- [ ] P11.3 — Stop microphone on tuner close
- [ ] P11.4 — Detect pitch/note
- [ ] P11.5 — Show frequency
- [ ] P11.6 — Show cents deviation
- [ ] P11.7 — Add A4 calibration
- [ ] P11.8 — Add tuning presets
- [ ] P11.9 — Tune smoothing/noise handling
- [ ] P11.10 — Test on mobile microphone

## Phase 12 — Lyrics, chords, and repertoire

- [ ] P12.1 — Define local song model
- [ ] P12.2 — Create song storage
- [ ] P12.3 — Associate song with pad/key
- [ ] P12.4 — Create setlist ordering
- [ ] P12.5 — Add song notes
- [ ] P12.6 — Add auto-scroll prototype
- [ ] P12.7 — Export/import repertoire
- [ ] P12.8 — Research Holyrics integration
- [ ] P12.9 — Prototype Holyrics pairing

## Phase 13 — Long-term product/ecosystem

- [ ] P13.1 — Define pad editor requirements
- [ ] P13.2 — Prototype pad package editor
- [ ] P13.3 — Add global variation names
- [ ] P13.4 — Generate pad.json from editor
- [ ] P13.5 — Export editor ZIP
- [ ] P13.6 — Define catalog data model
- [ ] P13.7 — Prototype official import feed
- [ ] P13.8 — Define licensing/security policy
- [ ] P13.9 — Evaluate native app direction
