# Recurring Schedule

## Platform: web

Local-first progressive web app (PWA) for planning, balancing, and checking off repeating routines across a full 365-day rolling calendar. No accounts, backend servers, or cloud tracking are required; all data persists in the browser's IndexedDB with optional offline caching via Workbox.

## Mode: operate

This is a daily-use operational utility designed for fast check-ins, calm multi-week planning, and effortless load balancing—not a marketing page or long-form editorial site.

## Core Workflows

- **Today (Default Mode):** Fast daily check-in showing today's effort capacity gauge, overdue catch-up items, scheduled tasks with inline checklists, quick Done / Move / Skip actions, and a compact 3-day lookahead.
- **Plan — Week:** 7-day interactive grid with daily effort gauges, drag-and-drop or keyboard/modal rescheduling, cooldown and conflict checks, and quick task completion.
- **Plan — Month:** Week-by-week calendar matrix showing weekly effort totals, balanced vs. elevated load bands, and quick drill-down into specific weeks.
- **Plan — Tasks:** Filterable catalog overview of recurring tasks with next scheduled date, last completed date, cadence rules, and a slide-over details drawer (view history, toggle checklists, add notes, edit, delete, export single `.ics`).
- **Plan — Overview:** 365-day load heatmap, day-of-week distribution chart against daily capacity, scheduling advisor list, and period telemetry strip.
- **Categories & Setup:** Dedicated Categories drawer for custom color-coded categories, Add Task modal with cadence/weekday/effort pickers, 4-step Onboarding tour with starter packs, Catch-Up modal for missed streaks, Rebalance diff preview with 20-step Undo, Settings (targets, Light/Dark/System theme, blackout windows, `.ics` export, daily digest), and zero-server QR/Sync Code + encrypted JSON backup transfer.

## Durable Product Constraints

- **Local-first & Offline:** Self-hosted fonts (`IBM Plex Sans` and `IBM Plex Mono`) cached via Workbox `woff2` precaching; zero external CDN dependencies.
- **Privacy transparency:** Users must be clearly informed that data lives in browser IndexedDB (clearing browsing history alone preserves it; clearing cookies & site data removes it) with one-click JSON export/import.
- **Dual-theme parity:** Light (`Mineral Porcelain`), Dark (`Pine Obsidian`), and System preferences must maintain WCAG AA contrast without CSS `!important` overrides.
- **Desktop & Mobile parity:** Seamless responsive layouts across desktop (1280px+) and mobile (390px+) with full-page mobile sheets (`MobilePageShell`), native `<dialog>` top-layer modals (`NativeDialog`), minimum `16px` mobile inputs to prevent iOS zoom, and `>= 11px` legible UI text.
- **Accessible by default:** Keyboard shortcuts, visible focus rings, screen-reader labels, scoped reduced-motion rules, forced-colors mode support, and non-color-only active indicators.
