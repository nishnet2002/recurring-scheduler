# Recurring Schedule Automation

A local-first Chrome web application for automating, balancing, and tracking recurring tasks over a **1-year (365-day / 52-week) horizon**. See [REQUIREMENTS.md](./REQUIREMENTS.md) for the full specification.

## Key Features

- **1-Year Conflict-Free Scheduling**: Automatically arranges `every_4_weeks`, `monthly`, `biweekly`, `weekly`, and `every_n_days` tasks across 365 days.
- **4-Week / Monthly Isolation & Cooldowns**: Prevents 4-week/monthly tasks from overlapping on the same day and enforces a minimum 28-day gap (no duplicates within a rolling 4-week window).
- **Anti-Bunching & Load Gradients**: Spreads tasks evenly across days and weeks, with continuous color gradients + numeric effort indicators across both the **52-Week Overview** and **Weekly Calendar**.
- **Task & Class Labeling**: Edit task labels, notes, cadences, effort weights (`1–5`), and skip policies. The first character of each Task Code automatically defines its Class (e.g., `1A1` → Class `1`, `2A` → Class `2`).
- **Interactive Weekly Calendar**: Drag-and-drop tasks with live Optimal / Warning / Conflict validation, or use the Move modal for cross-week moves, pinning, completion, and skipping.
- **Dynamic Rebalancing**: Adding a new task (e.g., a biweekly task from a chosen start date) or skipping an occurrence preserves completed/skipped/pinned history and rebalances future tasks automatically.
- **Chrome Local Datastore (IndexedDB)**: All accomplished tasks, schedules, and custom labels persist locally in Chrome IndexedDB, with JSON Export/Import backup and 20-step Undo.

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

## Running Continuously in the Background (Windows)

> **Important:** Chrome scopes **IndexedDB** to the exact origin (`http://localhost:4173`). Always open the same URL and port so your saved schedule and completed tasks remain available.

This repository includes [launch-hidden.vbs](./launch-hidden.vbs), which starts the lightweight production server (`npm run preview -- --host localhost --port 4173 --strictPort`) with no visible terminal window.

### 1. Build the App
```powershell
npm run build
```
*(Re-run `npm run build` whenever you pull or make code changes.)*

### 2. Auto-Start on Login via Windows Task Scheduler (Current User)
```powershell
$repoPath = (Resolve-Path .).Path

$action = New-ScheduledTaskAction `
  -Execute "wscript.exe" `
  -Argument ('"{0}\launch-hidden.vbs"' -f $repoPath)

$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)

Register-ScheduledTask `
  -TaskName "RecurringSchedulerApp" `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Description "Runs Recurring Schedule Automation locally on http://localhost:4173"

Start-ScheduledTask -TaskName "RecurringSchedulerApp"
```

To stop or remove the scheduled task later:
```powershell
Stop-ScheduledTask -TaskName "RecurringSchedulerApp"
Unregister-ScheduledTask -TaskName "RecurringSchedulerApp" -Confirm:$false
```

### 3. Alternative: Windows Startup Folder (`shell:startup`)
If Task Scheduler access is restricted on your machine, add a shortcut to [launch-hidden.vbs](./launch-hidden.vbs) in your user Startup folder:
```powershell
$repoPath = (Resolve-Path .).Path
$startupDir = [Environment]::GetFolderPath("Startup")
$wsh = New-Object -ComObject WScript.Shell
$shortcut = $wsh.CreateShortcut((Join-Path $startupDir "RecurringSchedulerApp.lnk"))
$shortcut.TargetPath = "wscript.exe"
$shortcut.Arguments = ('"{0}\launch-hidden.vbs"' -f $repoPath)
$shortcut.WorkingDirectory = $repoPath
$shortcut.Save()
```

### 4. Pin as a Chrome Desktop App
1. Open **`http://localhost:4173`** in Chrome.
2. Open Chrome's **`⋮` menu → Cast, save, and share → Create shortcut…** and check **Open as window**.
3. Pin the shortcut to your taskbar or desktop.

---

## Project Structure

- [src/engine/scheduler.ts](./src/engine/scheduler.ts) — 1-year constraint solver, dynamic rebalancing, and move validation
- [src/db/database.ts](./src/db/database.ts) — Dexie (`IndexedDB`) persistence, seeding, and JSON export/import
- [src/data/seedData.ts](./src/data/seedData.ts) — 15 seed tasks and class nomenclature helpers
- [src/utils/loadGradient.ts](./src/utils/loadGradient.ts) — Daily and weekly workload color gradient calculations
- [src/components/YearHeatmap.tsx](./src/components/YearHeatmap.tsx) — 52-week workload heatmap overview
- [src/components/WeeklyCalendar.tsx](./src/components/WeeklyCalendar.tsx) — 7-day interactive calendar with drag-and-drop
- [src/components/TaskCatalogDrawer.tsx](./src/components/TaskCatalogDrawer.tsx) — Task labeling and Class metadata manager
