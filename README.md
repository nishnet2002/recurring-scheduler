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
- **Anti-Bunching & Workload Gradients**: Balances daily and weekly effort (`1–5` effort weights) so no single day gets overloaded, visualized with clear workload gradients.
- **Allowed Weekday Rules**: Restrict any task to specific days (`M T W T F S S`) with quick presets like *Weekdays only*, *Weekends*, or custom day combinations.
- **History-Safe Dynamic Rebalancing**: Adding tasks, changing cadence, moving occurrences, or skipping items automatically rebalances future dates while preserving completed, skipped, and pinned history.

### Designed for Daily Use (Desktop & Mobile)
- **Week & Month Views**: Switch between a 7-day **Week** view (with drag-and-drop, live move validation, and quick reschedule) and a week-grouped **Month** view with weekly effort totals.
- **Planning Overview & Year Heatmap**: Track schedule health and inspect a GitHub-style 53×7 year activity grid tucked below your calendar.
- **Past-Due Catch-Up & Missed-Streak Alerts**: Resolve overdue tasks in one place (**Done**, **Move**, or **Skip**) and spot tasks missed or skipped `3+` times in a row.
- **Category & Task Manager**: Organize tasks by prefix-based categories (e.g., `1A1` → `Category 1`, `2A` → `Category 2`), edit labels and notes, and review completion history.
- **First-Time Onboarding & Mobile Polish**: Guided 4-step setup for new users, chronological `Mon–Sun` mobile week layout that auto-scrolls to Today, floating `Today` button, and full-page mobile views with browser Back-button support.

### Local-First Privacy & Resilience
- **100% Local Storage (IndexedDB)**: Everything stays on your device using Dexie v2, with automatic `navigator.storage.persist()` protection and live multi-tab sync (`BroadcastChannel`).
- **Offline PWA Support**: Cached for offline use via a Workbox service worker with a one-click update prompt whenever a new version ships.
- **Backups, Undo & Recovery**: Includes 20-step Undo, strictly validated JSON Export/Import with last-backup tracking, and a crash-safe **Emergency JSON Backup** boundary if anything unexpected occurs.

> [!NOTE]
> **Where is my data stored?**
> Your schedule is saved locally in your browser's **IndexedDB**. Clearing **browsing history** will *not* delete your tasks, though clearing **Site Data / Cookies & Site Data** for this origin will. Use **Settings → Export JSON** anytime to keep a portable backup or move to another device.

---

## Quick Start

### Using the App
1. Open the **[Live App](https://nishnet2002.github.io/recurring-scheduler/)** (works on desktop and mobile; installable as a PWA).
2. Walk through the quick **4-step onboarding** to explore the sample schedule or start customizing your own tasks.
3. Mark tasks **Done**, **Move**, or **Skip** directly from the **Week** or **Month** view, or open **Tasks** to add new recurring routines.
4. Open **Settings & Backup** anytime to check storage durability or export a JSON snapshot.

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
| `npm test` | Runs unit & integration tests with Vitest (jsdom + `fake-indexeddb`) |
| `npm run test:watch` | Runs Vitest in interactive watch mode |
| `npm run test:e2e` | Runs Playwright end-to-end & `@axe-core/playwright` WCAG accessibility tests |
| `npm run build` | Typechecks and builds the optimized production bundle + PWA service worker into `dist/` |
| `npm run preview` | Serves the built `dist/` bundle locally for production verification |

---

## Architecture & Project Map

Built with **React 19**, **TypeScript**, **Vite 6**, **Tailwind CSS v4**, **Dexie 4 (IndexedDB v2)**, and **vite-plugin-pwa (Workbox)**.

Key architectural highlights:
- **Granular IndexedDB v2 persistence** (`src/db/database.ts`) writes only changed records instead of rewriting full tables, and supports range queries and historical archiving.
- **Off-main-thread rebalancing** (`src/engine/schedulerWorker.ts` + `rebalanceAsync.ts`) automatically offloads solver runs to a Web Worker when active tasks exceed 30.
- **Lazy-loaded code splitting** keeps the initial JS payload lean while deferring secondary modals, drawers, and the year heatmap.
- **Unified native `<dialog>` overlays** (`src/components/NativeDialog.tsx`) power desktop modals and drawers with built-in focus trapping, Esc/backdrop dismissal, and `overscroll-behavior: contain`.

```text
recurring-scheduler/
├── src/
│   ├── engine/               # Constraint solver, rolling horizon extension, Web Worker offloading
│   │   ├── scheduler.ts
│   │   ├── schedulerWorker.ts
│   │   └── rebalanceAsync.ts
│   ├── db/                   # Dexie v2 schema, incremental writes, archiving, strict JSON import/export
│   │   └── database.ts
│   ├── hooks/                # Core state store, navigation/hash routing, responsive & midnight-date hooks
│   │   ├── useScheduleStore.ts
│   │   ├── useAppNavigation.ts
│   │   ├── useIsMobile.ts
│   │   └── useTodayIso.ts
│   ├── components/           # Calendar views, heatmap, native dialogs, drawers, onboarding, error boundary
│   ├── utils/                # UTC-safe dates, weekday rules, load gradients, streaks, tab sync, storage durability
│   ├── data/                 # Seed tasks and WCAG-accessible category palette
│   └── types/                # Shared TypeScript schedule models
├── e2e/                      # Playwright desktop/mobile E2E & axe-core accessibility suite
│   └── app.spec.ts
└── .github/workflows/        # Automated PR CI (ci.yml) & GitHub Pages deployment (deploy.yml)
```

---

## CI/CD & Deployment

- **Pull Request CI** ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)): Runs `typecheck`, `lint`, `test`, `build`, and Playwright E2E + accessibility checks on every pull request and push to `main`.
- **GitHub Pages Deployment** ([`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)): Automatically validates, builds, and deploys `dist/` to <https://nishnet2002.github.io/recurring-scheduler/> whenever changes land on `main`.

---

## Feedback & Contributing

Have an idea or spotted an issue?
- Browse upcoming milestones and planned phases on the **[Issues](https://github.com/nishnet2002/recurring-scheduler/issues)** and **[Milestones](https://github.com/nishnet2002/recurring-scheduler/milestones)** pages.
- Open a **[Bug Report](https://github.com/nishnet2002/recurring-scheduler/issues/new?labels=bug&title=%5BBug%5D%20)** or **[Feature Request](https://github.com/nishnet2002/recurring-scheduler/issues/new?labels=enhancement&title=%5BFeature%5D%20)**.
- Pull requests are welcome — please run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` before submitting.
