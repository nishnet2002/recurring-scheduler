# Changelog

All notable changes to Recurring Schedule are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Storage schema versions (`CURRENT_SCHEMA_VERSION` in `src/constants/version.ts`) are versioned independently from the app version.

## [1.5.0] - 2027-01-02

### Added
- **Today & Plan Workspace Modes** (#33): Dedicated daily focus view alongside Week, Month, Tasks, and Overview planning views with persistent hash routing.
- **The Quiet Almanac Design System & Themes** (#40–#42): Self-hosted IBM Plex typography, compact `DESIGN.md` tokens, social share cards/icons, and 6 selectable Light/Dark color palettes.
- **Native Swipe Flows & 3-Pane Period Pagers** (#44–#46): CSS Scroll Snap swipe-to-complete rows on Today & Catch-Up, horizontal swipe navigation with preview parity across Week/Month/Move mini-calendar, and native View Transitions.
- **Tabbed Settings & Inline Validation** (#48): 4 mounted single-row ARIA tabs (`Preferences`, `Schedule & Packs`, `Backup & Sync`, `Exports & Reminders`), integer/cross-field effort target validation, blackout window hints, dirty-state footer text, and blocked-notification recovery tips.
- **Emoji, Unicode & Primary-Key Safety** (#48): Shared `src/utils/textSafety.ts` helpers enforcing NFC-normalized search/dedup, grapheme-aware limits/passphrases, RFC 5545 grapheme-safe `.ics` line folding, legacy emoji ID import remapping, UTF-8 Drive multipart headers, and inline ASCII Short Code validation.
- **Custom Categories & Inline Creation** (#31): Human-friendly category names, accent swatches, and inline creation inside Add Task.
- **Coalesced IndexedDB Write Queue** (#38): Batches rapid edits safely to avoid race conditions and stale overwrites.
- **Tiered Impeccable Design CI** (#47): Pre-PR and PR CI static design guardrails via `scripts/design-check.mjs` without per-edit hook friction.
- **Versioning & Release Automation**: Added `scripts/bump-version.mjs`, `scripts/check-version.mjs` CI guard, `CONTRIBUTING.md`, `CHANGELOG.md`, and `.github/workflows/release.yml` to automatically tag `vX.Y.Z` and publish GitHub Releases on `main`.

### Changed
- Unified overlays onto `ResponsiveOverlay` and lazy-loaded `AppOverlays` with lightweight fallbacks (#47–#48).
- Extracted `ToastBanner`, `MobileQuickNav`, `PlanToolbar`, and `scheduleStore/{types,reducer}` and split `src/index.css` into `src/styles/{tokens,base,components,gestures}.css` (#48).
- Migrated `text-[11px]` utilities to `text-[0.6875rem]`, flattened nested `TasksOverviewPanel` cards, unified QR dark module color to `#101312`, and refreshed default seed routines/palette to Quiet Almanac tones (#48).
- Smoothed initial load hydration, suspended hidden mobile pager observers, and replaced View Transition `brightness()` filters with compositor-only opacity parallax (#46, #48).

### Fixed
- Startup loading recovery and Dexie schema migration hardening (#30).
- Checklist update race conditions and mobile hit-target sizing (#36–#37).
- Swipe row rest-position recovery, pager pane spacing, vertical scroll preservation, and drill-in transition bounce (#45, #47).
- Background IndexedDB persistence error banner with Retry Save / Export Backup actions and Cancel-capable destructive confirmations (#47).
- WCAG AA contrast, heading hierarchy, ARIA tablists, and Playwright axe-core overlay compliance across Light & Dark themes (#39, #47–#48).

## [1.4.0] - 2026-12-28

### Added
- Phase 4 (Expand) features and Dexie/JSON Schema v4: vacation & blackout windows, `.ics` calendar export, opt-in daily digest notifications, zero-server QR/sync codes, encrypted AES-256-GCM backups, optional Google Drive AppData sync, File System Access auto-backup, smart bottleneck advisor, trend charts, and shareable routine packs (#29).

## [1.3.0] - 2026-12-28

### Added
- Phase 3 (Delight): task notes, Today focus, Dark Mode, keyboard shortcuts, rebalance diff preview, Move mini-calendar, and curated starter packs (#27).

## [1.2.0] - 2026-12-27

### Added
- Phase 2 (Harden): Dexie v2 persistence, offline PWA service worker, unified native dialogs, and Playwright CI (#23).

## [1.0.0] - 2026-12-26

### Added
- Initial Recurring Schedule release with 365-day balanced scheduling, Phase 1 mobile onboarding, midnight refresh, direct editing, and quick reschedule (#22).
