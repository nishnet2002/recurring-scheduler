# Recurring Schedule Automation

A local-first Chrome web application for automating, balancing, and tracking recurring tasks over a **1-year (365-day / 52-week) horizon**. See [REQUIREMENTS.md](./REQUIREMENTS.md) for the full specification.

## Key Features

- **1-Year Conflict-Free Scheduling**: Automatically arranges `every_4_weeks`, `monthly`, `biweekly`, `weekly`, and `every_n_days` tasks across 365 days.
- **4-Week / Monthly Isolation & Cooldowns**: Prevents 4-week/monthly tasks from overlapping on the same day and enforces a minimum 28-day gap (no duplicates within a rolling 4-week window).
- **Anti-Bunching & Load Gradients**: Spreads tasks evenly across days and weeks, with continuous color gradients + numeric effort indicators across the **Weekly**, **Monthly**, and **Planning overview** views.
- **Week & Month Views**: Switch seamlessly between an interactive 7-day **Week** view (with drag-and-drop and live move validation) and a week-grouped **Month** view (with per-week totals and expandable task actions).
- **Collapsible Planning Overview**: Keeps the schedule front and center on load, with schedule health metrics and a GitHub-style 53×7 year activity tile grid tucked below the calendar.
- **Task & Category Labeling**: Edit task labels, notes, frequencies, effort weights (`1–5`), skip policies, and **Allowed Days** (`M T W T F S S` rules such as *Weekdays only*, *Mondays only*, or *Any of Tue, Wed, Thu*). The first character of each Task Code automatically defines its Category (e.g., `1A1` → `Category 1`, `2A` → `Category 2`).
- **Past-Due Catch-Up & Missed-Streak Alerts**: Surfaces overdue pending tasks in a catch-up modal with one-click **Done**, **Move**, or **Skip**, and highlights tasks missed or skipped `3+` times in a row on both calendar cards and the catch-up overview.
- **Dynamic Rebalancing**: Adding a new task (e.g., a biweekly task from a chosen start date), updating weekday rules, or skipping an occurrence preserves completed/skipped/pinned history and rebalances future tasks automatically.
- **Mobile-Friendly Controls**: Compact top bar, collapsible mobile filters, chronological `Mon–Sun` week layout that auto-scrolls to Today, a floating `Today` jump button, and scrollable overlays on small screens.
- **Browser Local Storage (IndexedDB)**: All completed tasks, schedules, and custom category labels persist locally in IndexedDB, with JSON Export/Import backup and 20-step Undo.

---

## Development & Build Commands

```powershell
# Install dependencies
npm install

# Run development server (default http://localhost:5173)
npm run dev

# Run unit & integration tests
npm test

# Typecheck
npm run typecheck

# Build production bundle (required before running preview)
npm run build
```

## GitHub Pages

Pushes to `main` run the [GitHub Pages workflow](./.github/workflows/deploy.yml), which runs the tests, builds the app, and deploys `dist/`. The Vite base path is set for the repository URL in GitHub Actions and remains `/` for local development.

The site is published at <https://nishnet2002.github.io/recurring-scheduler/>.

---

## Project Structure

- [src/engine/scheduler.ts](./src/engine/scheduler.ts) — 1-year constraint solver, dynamic rebalancing, and move validation
- [src/db/database.ts](./src/db/database.ts) — Dexie (`IndexedDB`) persistence, seeding, and JSON export/import
- [src/data/seedData.ts](./src/data/seedData.ts) — 15 seed tasks and category helpers
- [src/utils/dates.ts](./src/utils/dates.ts) — UTC-safe date, week, and month helpers
- [src/utils/taskAttention.ts](./src/utils/taskAttention.ts) — Past-due pending task detection and `3+` consecutive miss/skip streak tracking
- [src/utils/weekdayRules.ts](./src/utils/weekdayRules.ts) — Allowed-weekday normalization and plain-English rule summaries
- [src/utils/loadGradient.ts](./src/utils/loadGradient.ts) — Daily and weekly workload color gradient calculations
- [src/components/WeeklyCalendar.tsx](./src/components/WeeklyCalendar.tsx) — 7-day interactive calendar with drag-and-drop and mobile auto-scroll to Today
- [src/components/MonthCalendar.tsx](./src/components/MonthCalendar.tsx) — Week-grouped monthly calendar with per-week totals and expandable task actions
- [src/components/YearHeatmap.tsx](./src/components/YearHeatmap.tsx) — GitHub-style 53×7 year activity tile overview
- [src/components/TaskCatalogDrawer.tsx](./src/components/TaskCatalogDrawer.tsx) — Task labeling and Category manager
- [src/components/WeekdayRulePicker.tsx](./src/components/WeekdayRulePicker.tsx) — Compact 7-day toggle bar and presets for allowed weekdays
- [src/components/PastDueModal.tsx](./src/components/PastDueModal.tsx) — Catch-up and missed-streak review dialog
- [src/components/AddTaskModal.tsx](./src/components/AddTaskModal.tsx), [MoveOccurrenceModal.tsx](./src/components/MoveOccurrenceModal.tsx), [SkipConfirmModal.tsx](./src/components/SkipConfirmModal.tsx), [SettingsBackupModal.tsx](./src/components/SettingsBackupModal.tsx) — Mobile-scrollable action and settings modals
- [src/engine/__tests__/scheduler.test.ts](./src/engine/__tests__/scheduler.test.ts), [src/components/__tests__/uiFixes.test.tsx](./src/components/__tests__/uiFixes.test.tsx), [src/utils/__tests__/dates.test.ts](./src/utils/__tests__/dates.test.ts), [src/utils/__tests__/taskAttention.test.ts](./src/utils/__tests__/taskAttention.test.ts), [src/utils/__tests__/weekdayRules.test.ts](./src/utils/__tests__/weekdayRules.test.ts) — Engine, UI, and utility tests
