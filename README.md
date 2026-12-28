# Recurring Schedule Automation

[![CI](https://github.com/nishnet2002/recurring-scheduler/actions/workflows/ci.yml/badge.svg)](https://github.com/nishnet2002/recurring-scheduler/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/nishnet2002/recurring-scheduler/actions/workflows/deploy.yml/badge.svg)](https://github.com/nishnet2002/recurring-scheduler/actions/workflows/deploy.yml)

A **local-first, offline-ready web app** for automating, balancing, and tracking recurring tasks across a **rolling 365-day horizon** — with zero accounts, zero servers, and instant browser storage.

**[Launch Live App](https://nishnet2002.github.io/recurring-scheduler/)** · **[Report a Bug](https://github.com/nishnet2002/recurring-scheduler/issues/new?labels=bug&title=%5BBug%5D%20)** · **[Request a Feature](https://github.com/nishnet2002/recurring-scheduler/issues/new?labels=enhancement&title=%5BFeature%5D%20)** · **[Roadmap Milestones](https://github.com/nishnet2002/recurring-scheduler/milestones)** · **[Specification](./REQUIREMENTS.md)**

---

## Why Recurring Schedule Automation?

Most to-do apps let recurring tasks pile up on the same day or silently drift out of balance. **Recurring Schedule Automation** runs a constraint solver right in your browser to spread recurring work evenly across the year while respecting your rules:

### Smart Scheduling Engine
- **Rolling 365-Day Horizon**: Schedules `weekly`, `biweekly`, `every_4_weeks`, `monthly`, and `every_n_days` tasks a full year ahead — and automatically extends the horizon as time passes without modifying past entries.
- **Monthly & 4-Week Isolation**: Keeps heavy 4-week and monthly tasks from landing on the same day and enforces a minimum 28-day cooldown gap.
- **Anti-Bunching & Workload Gradients**: Balances daily and weekly effort (`1–5` effort weights) so no single day gets overloaded, visualized with contrast-checked light & dark workload gradients.
- **Allowed Weekday Rules**: Restrict any task to specific days (`M T W T F S S`) with quick presets like *Weekdays only*, *Weekends*, or custom combinations.
- **Explainable Dynamic Rebalancing**: Adding tasks, changing cadence, moving occurrences, or skipping items automatically rebalances future dates while preserving completed, skipped, and pinned history — with a **"See what changed"** diff preview and one-click **Undo**.

### Designed for Daily Use (Desktop & Mobile)
- **Five Focused Views**: Switch with clicks or keyboard arrows (`←`/`→`/`Home`/`End`) between **Today** (daily focus + overdue catch-up + 3-day preview), **Week** (7-day drag-and-drop), **Month** (week-grouped totals), **Tasks** (history & next dates), and **Overview** (53×7 year activity heatmap).
- **Human-First Naming & Explicit Categories**: Lead every card with a clear **Task Name**, pick any **Category** independently, and let short codes auto-generate (or customize them anytime).
- **Visual Move Mini-Calendar & Quick Reschedule**: Reschedule with one-tap shortcuts (*Tomorrow*, *Next light day*, *+1 Week*) or a color-coded month mini-calendar highlighting **Optimal**, **Busy**, **Conflict**, and **Disallowed** dates.
- **Occurrence Notes & Bulk Past-Due Catch-Up**: Log completion or skip notes (e.g., *"Changed filter MERV-13"*, *"Skipped — traveling"*), resolve overdue items individually or in bulk (**Mark selected done**, **Skip all & rebalance**), and spot `3+` missed-streak alerts.
- **Curated Starter Packs & Clean-Slate Onboarding**: Start in seconds with **Home Maintenance**, **Personal Wellness & Admin**, **Vehicle & Yard Care**, **DevOps & Solo-Founder**, **Classic 15**, or **Blank Slate** — or **Merge** additional packs into an existing schedule without wiping your tasks.
- **Dark Mode & Desktop Keyboard Shortcuts**: Choose **System**, **Light**, or **Dark** appearance in Settings, and fly through your schedule with `N` (Add), `T` (Today), `[`/`]` (Prev/Next), `/` (Search), `⌘Z`/`Ctrl+Z` (Undo), and `?` (Shortcuts help).

### Local-First Privacy, Migrations & PWA Resilience
- **100% Local Storage (IndexedDB / Dexie v3)**: Everything stays on your device with automatic `navigator.storage.persist()` protection, >1-year historical archiving, and live multi-tab sync (`BroadcastChannel`).
- **Versioned JSON Backups & Schema Migrations**: Strictly validated JSON Export/Import includes archived history, stamps app & schema versions, automatically migrates older backups (`v1 → v2 → v3`), and guards against importing backups from newer app versions into stale tabs.
- **Offline PWA & Live Build Info**: Cached for offline use via a Workbox service worker with a one-click update banner, a live build version badge (`v1.3.0 · <sha>`) across Footer / About Us / Settings, a manual **Check for updates** control, 20-step Undo, and a crash-safe **Emergency JSON Backup** boundary.

> [!NOTE]
> **Where is my data stored?**
> Your schedule is saved locally in your browser's **IndexedDB**. Clearing **browsing history** will *not* delete your tasks, though clearing **Site Data / Cookies & Site Data** for this origin will. Use **Settings → Export JSON Backup** anytime to keep a portable backup or move to another device.

---

## Quick Start

### Using the App
1. Open the **[Live App](https://nishnet2002.github.io/recurring-scheduler/)** (works on desktop and mobile; installable as a PWA).
2. Walk through the quick **4-step onboarding** and pick a curated **Starter Pack** (or **Blank Slate**).
3. Use **Today** or **Week** view to check off, move, skip, or log notes on tasks — press `?` on desktop for keyboard shortcuts.
4. Open **Settings & Backup** anytime to switch appearance (**System / Light / Dark**), merge additional starter packs, check for PWA updates, or export a JSON snapshot.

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
| `npm test` | Runs unit & integration tests with Vitest (`fake-indexeddb`) |
| `npm run test:watch` | Runs Vitest in interactive watch mode |
| `npm run test:coverage` | Runs Vitest with V8 source-code coverage reporting |
| `npm run test:e2e` | Runs Playwright end-to-end & `@axe-core/playwright` WCAG audits (Light & Dark Mode, desktop & mobile) |
| `npm run build` | Typechecks and builds the optimized production bundle + PWA service worker into `dist/` |
| `npm run preview` | Serves the built `dist/` bundle locally for production verification |

---

## Architecture & Project Map

Built with **React 19**, **TypeScript**, **Vite 6**, **Tailwind CSS v4**, **Dexie 4 (IndexedDB v3)**, and **vite-plugin-pwa (Workbox)**.

Key architectural highlights:
- **Granular IndexedDB v3 persistence & sequential migrations** (`src/db/database.ts`, `src/db/migrations.ts`) write only changed records, support date-range queries and historical archiving, and upgrade both IndexedDB and JSON backups cleanly (`v1 → v2 → v3`).
- **Off-main-thread rebalancing** (`src/engine/schedulerWorker.ts` + `rebalanceAsync.ts`) automatically offloads solver runs to a Web Worker when active tasks exceed 30.
- **Lazy-loaded code splitting** keeps the initial JS payload lean while deferring secondary modals, drawers, and the year heatmap.
- **Unified native `<dialog>` overlays** (`src/components/NativeDialog.tsx`) power desktop modals and drawers with built-in focus trapping, Esc/backdrop dismissal, and `overscroll-behavior: contain`, while mobile uses full-page hash-routed views (`MobilePageShell`).
- **Automated build metadata** (`vite.config.ts`, `src/constants/version.ts`) injects app version, commit SHA, build timestamp, and `<meta name="app-version">` at build time and pre-fills GitHub bug reports.

```text
recurring-scheduler/
├── src/
│   ├── engine/               # Constraint solver, rolling horizon extension, Web Worker offloading
│   │   ├── scheduler.ts
│   │   ├── schedulerWorker.ts
│   │   └── rebalanceAsync.ts
│   ├── db/                   # Dexie v3 schema, sequential migrations, incremental writes, archiving, JSON backup
│   │   ├── database.ts
│   │   └── migrations.ts
│   ├── hooks/                # Schedule store, mobile/desktop navigation, keyboard shortcuts, responsive & midnight hooks
│   │   ├── useScheduleStore.ts
│   │   ├── useAppNavigation.ts
│   │   ├── useKeyboardShortcuts.ts
│   │   ├── useIsMobile.ts
│   │   └── useTodayIso.ts
│   ├── components/           # Today/Week/Month/Tasks/Overview views, Move mini-calendar, rebalance diff, native dialogs, empty state
│   ├── data/                 # Seed tasks, WCAG-accessible palette, and 6 curated starter template packs
│   ├── utils/                # UTC-safe dates, weekday rules, load gradients, theme sync, rebalance diffs, streaks, tab sync, PWA update check
│   ├── constants/            # Build version metadata & pre-filled GitHub links
│   └── types/                # Shared TypeScript schedule models
├── e2e/                      # Playwright desktop/mobile E2E & Light/Dark axe-core accessibility suite
│   └── app.spec.ts
└── .github/workflows/        # Automated PR CI (ci.yml) & GitHub Pages deployment (deploy.yml)
```

---

## CI/CD & Deployment

- **Pull Request CI** ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)): Runs `typecheck`, `lint`, `test`, `build`, and Playwright E2E + Light/Dark accessibility checks on every pull request and push to `main`.
- **GitHub Pages Deployment** ([`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)): Automatically validates, builds, and deploys `dist/` to <https://nishnet2002.github.io/recurring-scheduler/> whenever changes land on `main`.

---

## Feedback & Contributing

Have an idea or spotted an issue?
- Browse upcoming milestones and planned phases on the **[Issues](https://github.com/nishnet2002/recurring-scheduler/issues)** and **[Milestones](https://github.com/nishnet2002/recurring-scheduler/milestones)** pages.
- Open a **[Bug Report](https://github.com/nishnet2002/recurring-scheduler/issues/new?labels=bug&title=%5BBug%5D%20)** or **[Feature Request](https://github.com/nishnet2002/recurring-scheduler/issues/new?labels=enhancement&title=%5BFeature%5D%20)**.
- Pull requests are welcome — please run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` before submitting.
