# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** Individuals managing personal, home, health, and admin routines who want fast daily check-ins and balanced weeks.
- **Secondary:** Solo professionals tracking recurring work/ops maintenance alongside personal routines, and households or friends exchanging sanitized routine packs across devices without accounts.

## Product Purpose

Recurring Schedule is a local-first, offline-ready progressive web app (PWA) for planning, balancing, and checking off repeating routines across a rolling 365-day horizon. It eliminates heavy-day pileups and silent schedule drift while keeping daily execution calm and fast with zero accounts, backend servers, or cloud tracking.

## Positioning

A calm Today-first check-in experience that keeps multi-week planning and rebalancing out of the way until needed—backed by an in-browser 365-day constraint solver (1–5 effort weights, 28-day cooldowns, fixed vs. floating completion-anchored recurrence, allowed-weekday rules, and blackout windows) running 100% locally in the browser.

## Operating Context

- **Two primary modes:** `Today` (default daily focus with inline checklists, quick Done / Move / Skip actions, mobile swipe right to complete/undo & swipe left for Move/Skip, overdue catch-up, and 3-day lookahead) and `Plan` (`Week` and `Month` with mobile 3-pane swipe paging, `Tasks`, and `Overview` views).
- **Supporting workflows:** Dedicated `Categories` drawer, 4-step onboarding tour with starter packs, `Catch-Up` modal for missed streaks, explainable rebalance diff preview with 20-step Undo, and `Settings & Backup` (appearance, capacity targets, vacation/blackout windows, `.ics` calendar export, optional local daily digest notifications).
- **Portability & offline environment:** Offline PWA caching via Workbox, multi-tab sync via `BroadcastChannel`, zero-server QR/Sync Codes (`RS4Q` / `RS4F` / `RS4E`), AES-256-GCM encrypted JSON backups, File System Access API auto-backup, and optional user-owned Google Drive AppData sync.

## Capabilities and Constraints

- **Strictly local-first storage:** All tasks, categories, and completion history live in browser IndexedDB (Dexie v4) with automatic `navigator.storage.persist()` request. UI must clearly disclose that clearing browsing history alone preserves data while clearing cookies & site data (or closing Private/Incognito windows) deletes it.
- **Immutable history during rebalancing:** Completed, skipped, and pinned occurrences remain untouched while future dates rebalance smoothly with explainable diffs and 20-step Undo. Rebalancing offloads to a Web Worker when active tasks exceed 30.
- **Desktop & mobile parity:** Native `<dialog>` top-layer overlays (`NativeDialog`) and keyboard shortcuts on desktop (`1280px+`), paired with full-page hash-routed views (`MobilePageShell`) using native OS History API edge-swipe back with progressive typed View Transitions (`drill-in`/`drill-out`), CSS Scroll Snap row actions (`Today` & `Catch-Up`), 3-pane calendar paging (`Week`, `Month`, `MoveMiniCalendar`), `>= 16px` mobile inputs, and full tap/keyboard parity on mobile (`390px+`).
- **Zero external dependencies at runtime:** Offline-ready fonts and assets with zero external CDNs, analytics, or developer servers.
- **Terminology:** `Today` vs. `Plan`, `Categories` (independent of task names), `effort points` (`1–5`), `fixed` vs. `floating` recurrence, `blackout windows`.

## Brand Commitments

- **Product name:** Recurring Schedule (repository `nishnet2002/recurring-scheduler`, deployed on GitHub Pages).
- **Voice:** Plain-spoken, calm, transparent utility copy with zero marketing hype.
- **Open-source transparency:** Surface live build version and commit SHA metadata with direct GitHub links for bug reports, feature requests, issues, and source code.

## Evidence on Hand

- **Live deployment:** `https://nishnet2002.github.io/recurring-scheduler/`
- **Source & feedback:** `https://github.com/nishnet2002/recurring-scheduler` (GitHub Issues & source)
- **Repository docs & data:** `README.md`, `REQUIREMENTS.md`, built-in starter packs (`src/data/starterPacks.ts`)
- **Automated verification:** Vitest unit/integration suite (`src/**/__tests__/`) and Playwright + `@axe-core/playwright` E2E checks (`e2e/app.spec.ts`)
- **Absences not to fabricate:** No customer testimonials, user counts, press mentions, pricing tiers, or commercial claims.

## Product Principles

1. **Today-first calm execution:** Open directly to today's actionable tasks; keep multi-week planning, heatmaps, and rebalancing tucked into Plan mode until needed.
2. **Strictly local-first and offline-ready:** Keep all user data on-device in IndexedDB with honest browser-storage warnings and portable JSON, QR/Sync Code, encrypted backup, and `.ics` exports—never require accounts, servers, or tracking.
3. **Protect history and prevent pileups:** Keep completed, skipped, and pinned occurrences immutable while smoothing future load with explainable rebalance diffs and 20-step Undo.
4. **Open-source transparency with real evidence only:** Surface real build metadata, source links, and verified capabilities; never fabricate testimonials, metrics, or marketing claims.

## Accessibility & Inclusion

- Automated `@axe-core/playwright` verification (`e2e/app.spec.ts`) enforces zero critical or serious violations across Light and Dark modes on desktop (`1280×800`) and mobile (`390×844`).
- Maintain keyboard shortcuts and focus management, screen-reader landmarks/labels, reduced-motion respect, forced-colors support, and non-color-only state indicators.
