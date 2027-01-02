# Recurring Schedule Automation

[![CI](https://github.com/nishnet2002/recurring-scheduler/actions/workflows/ci.yml/badge.svg)](https://github.com/nishnet2002/recurring-scheduler/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/nishnet2002/recurring-scheduler/actions/workflows/deploy.yml/badge.svg)](https://github.com/nishnet2002/recurring-scheduler/actions/workflows/deploy.yml)

A **local-first, offline-ready web app** for automating, balancing, and tracking recurring tasks across a **rolling 365-day horizon** — with zero accounts, zero servers, and instant browser storage.

**[Launch Live App](https://nishnet2002.github.io/recurring-scheduler/)** · **[Report a Bug](https://github.com/nishnet2002/recurring-scheduler/issues/new?labels=bug&title=%5BBug%5D%20)** · **[Request a Feature](https://github.com/nishnet2002/recurring-scheduler/issues/new?labels=enhancement&title=%5BFeature%5D%20)** · **[Roadmap Milestones](https://github.com/nishnet2002/recurring-scheduler/milestones)** · **[Specification](./REQUIREMENTS.md)**

---

## Why Recurring Schedule Automation?

Most to-do apps let recurring tasks pile up on the same day or silently drift out of balance. **Recurring Schedule Automation** runs a constraint solver right in your browser to spread recurring work evenly across the year while respecting your rules:

### Smart Scheduling Engine
- **Rolling 365-Day Horizon**: Schedules `weekly`, `biweekly`, `every_4_weeks`, `monthly`, `quarterly`, `semi_annual`, `annual`, and `every_n_days` tasks a full year ahead — and automatically extends the horizon as time passes without modifying past entries.
- **Floating (Completion-Anchored) Recurrence**: Choose between **Fixed** calendar intervals or **Floating** mode, which shifts future occurrences relative to when you actually completed the task.
- **Monthly, Quarterly, Annual & Nth-Weekday Rules**: Keeps heavy periodic tasks spaced apart, enforces cooldown gaps, and supports rules like *1st Saturday* or *Last Friday* of the month.
- **Vacation & Blackout Windows**: Block off trips or busy stretches in **Settings** so tasks automatically redistribute around away dates without triggering false missed-streak warnings.
- **Anti-Bunching, Weekday Rules & Checklists**: Balances daily and weekly effort (`1–5` effort weights), restricts tasks to allowed weekdays (`M T W T F S S`), and supports optional per-task mini checklists (1–8 steps).
- **Explainable Dynamic Rebalancing**: Adding tasks, changing cadence, moving occurrences, or skipping items automatically rebalances future dates while preserving completed, skipped, and pinned history — with a **"See what changed"** diff preview and one-click **Undo**.

### Designed for Daily Use (Desktop & Mobile)
- **Five Focused Views**: Switch with clicks or keyboard arrows (`←`/`→`/`Home`/`End`) between **Today** (daily focus + inline checklists + overdue catch-up + 3-day preview), **Week** (7-day drag-and-drop & mobile swipe paging), **Month** (week-grouped totals & mobile swipe paging), **Tasks** (history & next dates), and **Overview** (53×7 year activity heatmap + **Smart Bottleneck Advisor** + 6-month consistency & day-of-week workload charts + **Shareable Routine Packs**).
- **Human-First Naming & Explicit Categories**: Lead every card with a clear **Task Name**, pick any **Category** independently, and let short codes auto-generate (or customize them anytime).
- **Visual Move Mini-Calendar & Quick Reschedule**: Reschedule with one-tap shortcuts (*Tomorrow*, *Next light day*, *+1 Week*) or a swipeable color-coded month mini-calendar highlighting **Optimal**, **Busy**, **Conflict**, and **Disallowed** dates.
- **Occurrence Notes, Mini Checklists & Mobile Swipe Triage**: Check off steps inline in **Today** or the task drawer, log completion or skip notes, swipe right to complete/undo on mobile in **Today** & **Catch-Up** (`Swipe → done`) alongside direct inline **Move** and **Skip** actions, resolve overdue items in bulk (**Mark selected done**, **Skip all & rebalance**), and spot `3+` missed-streak alerts (blackout-aware).
- **Calendar Interoperability & Local Daily Digest**: Export upcoming tasks (30 / 90 / 365 days) as RFC 5545 `.ics` files, open single-event **Google Calendar** / `.ics` links from any task drawer, and opt into local daily digest browser notifications.
- **Curated & Shareable Routine Packs**: Start in seconds with built-in packs, **Merge** packs without wiping existing tasks, or share sanitized routine links/JSON (`#/import-pack?pack=...`) that strip personal completion history and blackout dates.
- **Dark Mode & Desktop Keyboard Shortcuts**: Choose **System**, **Light**, or **Dark** appearance in Settings, and fly through your schedule with `N` (Add), `T` (Today), `[`/`]` (Prev/Next), `/` (Search), `⌘Z`/`Ctrl+Z` (Undo), and `?` (Shortcuts help).

### Local-First Privacy, Sync, Migrations & PWA Resilience
- **100% Local Storage (IndexedDB / Dexie v4)**: Everything stays on your device with automatic `navigator.storage.persist()` protection, >1-year historical archiving, and live multi-tab sync (`BroadcastChannel`).
- **Zero-Server Sync & Automated Backups**: Transfer between devices with compressed **QR & Sync Codes** (`RS4Q.`/`RS4F.`/`RS4E.`), link a local JSON file via the **File System Access API** for debounced auto-backups, create **AES-256-GCM passphrase-encrypted backups**, or optionally connect your own OAuth Client ID for encrypted **Google Drive AppData** sync with timestamp-based conflict merging.
- **Versioned JSON Backups & Schema Migrations**: Strictly validated JSON Export/Import includes archived history, surfaces a backup-health badge after `20+` unsaved changes, stamps app & schema versions, automatically migrates older backups (`v1 → v2 → v3 → v4`), and guards against importing newer schemas into stale tabs.
- **Offline PWA & Live Build Info**: Cached for offline use via a Workbox service worker with a one-click update banner, a live build version badge (`v<version> · <sha>`) across Footer / About Us / Settings, a manual **Check for updates** control, 20-step Undo, and a crash-safe **Emergency JSON Backup** boundary.

> [!NOTE]
> **Where is my data stored?**
> Your schedule is saved locally in your browser's **IndexedDB**. Clearing **browsing history** will *not* delete your tasks, though clearing **Site Data / Cookies & Site Data** for this origin will. Use **Settings → Export JSON Backup**, **Sync Code / QR**, or **Auto-Backup File** anytime to keep a portable backup or move to another device.

---

## Quick Start

### Using the App
1. Open the **[Live App](https://nishnet2002.github.io/recurring-scheduler/)** (works on desktop and mobile; installable as a PWA).
2. Walk through the quick **4-step onboarding** and pick a curated **Starter Pack** (or **Blank Slate**).
3. Use **Today** or **Week** view to check off tasks and mini checklists, move, skip, or log notes — press `?` on desktop for keyboard shortcuts.
4. Check **Overview** for the **Smart Bottleneck Advisor**, 6-month consistency & day-of-week workload charts, and **Shareable Routine Packs**.
5. Open **Settings & Backup** anytime to switch appearance (**System / Light / Dark**), add **Vacation & Blackout Windows**, export `.ics` calendars, generate **QR / Sync Codes**, configure encrypted or Drive backups, or merge starter packs.

### Running Locally

**Prerequisites:** Node.js `20+` and `npm`.

```bash
# 1. Clone the repository
git clone https://github.com/nishnet2002/recurring-scheduler.git
cd recurring-scheduler

# 2. Install dependencies
npm install

# 3. Start the dev server (http://localhost:5173)
npm run dev
```

---

## Scripts & Quality Checks

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server with HMR at `http://localhost:5173` |
| `npm run typecheck` | Runs strict TypeScript checking (`tsc --noEmit`) |
| `npm run lint` | Runs ESLint across the codebase |
| `npm run design:check` | Runs Impeccable artifact doctor + static detector on changed UI files only (pre-PR) |
| `npm run design:scan` | Runs Impeccable artifact doctor + full `src/` static UI guardrail scan (CI) |
| `npm test` | Runs unit & integration tests with Vitest (`fake-indexeddb`) |
| `npm run test:watch` | Runs Vitest in interactive watch mode |
| `npm run test:coverage` | Runs Vitest with V8 source-code coverage reporting |
| `npm run test:e2e` | Runs Playwright end-to-end & `@axe-core/playwright` WCAG audits (Light & Dark Mode, desktop & mobile) |
| `npm run build` | Typechecks and builds the optimized production bundle + PWA service worker into `dist/` |
| `npm run preview` | Serves the built `dist/` bundle locally for production verification |

### Tiered UI Quality & Impeccable Cadence
To keep small edits fast while catching regressions at the right layer:
- **During edits:** Automatic per-edit design hooks are **disabled** (`hook.enabled: false`) so small refactors and iterations have zero hook overhead.
- **Before opening a UI PR:** Run `npm run design:check` (checks `DESIGN.md` sidecar freshness + scans changed UI files) alongside `npm run typecheck`, `npm run lint`, and `npm test`.
- **On every Pull Request (CI):** GitHub Actions runs `node scripts/design-check.mjs --github` (universal static defects & artifact health) plus Playwright E2E and `@axe-core/playwright` WCAG checks across views and overlays.
- **On major UI features & milestones (on-demand):** Run `/impeccable critique`, `/impeccable audit`, and `/impeccable polish` manually, and re-stamp `.impeccable/design.json` whenever `DESIGN.md` tokens or primitives change.

---

## Architecture & Project Map

Built with **React 19**, **TypeScript**, **Vite 6**, **Tailwind CSS v4**, **Dexie 4 (IndexedDB v4)**, **uqr**, and **vite-plugin-pwa (Workbox)**.

Key architectural highlights:
- **Granular IndexedDB v4 persistence & sequential migrations** (`src/db/database.ts`, `src/db/migrations.ts`) write only changed records, support date-range queries, historical archiving, and backup change counters, and upgrade both IndexedDB and JSON backups cleanly (`v1 → v2 → v3 → v4`).
- **Off-main-thread rebalancing** (`src/engine/schedulerWorker.ts` + `rebalanceAsync.ts`) automatically offloads solver runs to a Web Worker when active tasks exceed 30.
- **Zero-backend privacy-first sync & interoperability** (`src/utils/syncCode.ts`, `cryptoBackup.ts`, `stateMerge.ts`, `fileAutoBackup.ts`, `googleDriveSync.ts`, `icsExport.ts`, `sharePack.ts`) enable QR/text transfer, AES-256-GCM encryption, optional Drive AppData sync, RFC 5545 calendar export, and sanitized routine sharing.
- **Lazy-loaded code splitting** keeps the initial JS payload lean while deferring secondary modals, drawers, QR transfer (`uqr`), insights charts, and the year heatmap.
- **Unified native `<dialog>` overlays** (`src/components/NativeDialog.tsx`) power desktop modals and drawers with built-in focus trapping, Esc/backdrop dismissal, and `overscroll-behavior: contain`, while mobile uses full-page hash-routed views (`MobilePageShell`) with native OS History API edge-swipe back, progressive typed View Transitions (`src/utils/viewTransitions.ts`), and native CSS Scroll Snap primitives (`SwipeActionRow`, `SwipePeriodPager`).
- **Automated build metadata** (`vite.config.ts`, `src/constants/version.ts`) injects app version, commit SHA, build timestamp, and `<meta name="app-version">` at build time and pre-fills GitHub bug reports.

```text
recurring-scheduler/
├── src/
│   ├── engine/               # Constraint solver (floating, periodic, Nth-weekday, blackout), rolling horizon, Worker offloading
│   │   ├── scheduler.ts
│   │   ├── schedulerWorker.ts
│   │   └── rebalanceAsync.ts
│   ├── db/                   # Dexie v4 schema, sequential migrations, incremental writes, archiving, backup counter
│   │   ├── database.ts
│   │   └── migrations.ts
│   ├── hooks/                # Schedule store, navigation, daily digest reminders, keyboard shortcuts, responsive & midnight hooks
│   │   ├── useScheduleStore.ts
│   │   ├── useAppNavigation.ts
│   │   ├── useDailyDigestReminder.ts
│   │   ├── useKeyboardShortcuts.ts
│   │   ├── useIsMobile.ts
│   │   └── useTodayIso.ts
│   ├── components/           # Today/Week/Month/Tasks/Overview views, Insights & Advisor, Sync/QR, Share Pack import, Checklists, native dialogs
│   ├── data/                 # Seed tasks, WCAG-accessible palette, and 6 curated starter template packs
│   ├── utils/                # Dates, weekday/Nth-weekday/blackout rules, ICS export, reminders, crypto, merge, QR/sync codes, advisor, trends, share packs
│   ├── constants/            # Build version metadata & pre-filled GitHub links
│   └── types/                # Shared TypeScript schedule models
├── e2e/                      # Playwright desktop/mobile E2E & Light/Dark axe-core accessibility suite
│   └── app.spec.ts
└── .github/workflows/        # Automated PR CI (ci.yml) & GitHub Pages deployment (deploy.yml)
```

---

## CI/CD & Deployment

- **Pull Request CI** ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)): Runs version/changelog validation, `typecheck`, `lint`, tiered design checks, unit tests, production `build`, and Playwright E2E + Light/Dark accessibility checks on every pull request and push to `main`.
- **GitHub Pages Deployment** ([`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)): Automatically validates version metadata, builds `dist/`, and deploys continuously to <https://nishnet2002.github.io/recurring-scheduler/> whenever changes land on `main`.
- **Automated Releases** ([`.github/workflows/release.yml`](./.github/workflows/release.yml)): When `package.json` advances on `main`, automatically tags `vX.Y.Z` and publishes a GitHub Release using notes extracted from [`CHANGELOG.md`](./CHANGELOG.md).
- **Workflow & Versioning Policy**: See [`CONTRIBUTING.md`](./CONTRIBUTING.md) for the GitHub Flow branching model, SemVer rules, and decoupled storage schema versioning.

---

## Feedback & Contributing

Have an idea or spotted an issue?
- Browse upcoming milestones and planned phases on the **[Issues](https://github.com/nishnet2002/recurring-scheduler/issues)** and **[Milestones](https://github.com/nishnet2002/recurring-scheduler/milestones)** pages.
- Open a **[Bug Report](https://github.com/nishnet2002/recurring-scheduler/issues/new?labels=bug&title=%5BBug%5D%20)** or **[Feature Request](https://github.com/nishnet2002/recurring-scheduler/issues/new?labels=enhancement&title=%5BFeature%5D%20)**.
- Pull requests are welcome — please run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` before submitting.
