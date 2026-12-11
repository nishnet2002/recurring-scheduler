# Product Requirements Document: Recurring Schedule Automation

## 1. Overview & Objectives
Build a local-first Chrome browser web application that automates scheduling of recurring tasks over a **1-year (365-day / 52-week) horizon**. The system prevents task bunching, isolates monthly / 4-week tasks from overlapping, prevents duplicate occurrences inside cooldown windows, dynamically rebalances future schedules when tasks are added or skipped, visualizes daily and weekly workload through continuous color gradients, and persists all task definitions, schedules, and completion history in Chrome's local datastore (`IndexedDB`).

---

## 2. Nomenclature & Initial Task Catalog

### 2.1 Task ID & Class Nomenclature
- **First Character = Task Class**: Every task code's leading character defines its `classCode` (e.g., `1A1` -> Class `1`, `2B` -> Class `2`).
- Classes support user-defined names, color badges, and filtering (e.g., Class `1` = Primary / Deep Tasks, Class `2` = Routine / Operational Tasks).
- Newly created tasks extract `classCode` automatically from the first character of the task code (with support for naming/coloring newly introduced class identifiers).

### 2.2 Seed Task List
| Cadence | Task Codes | Count | Occurrences / 28 Days | Annual Occurrences (52 Wks) |
|---|---|---|---|---|
| **Every 4 Weeks** (28-day cycle) | `1A1`, `1B1`, `1B2`, `1C2`, `1D4`, `1E1`, `1E2`, `1E3`, `1E4`, `2CA`, `2CB` | 11 | 11 | 143 |
| **Weekly** (7-day cycle) | `2B`, `2DA`, `2DB` | 3 | 12 | 156 |
| **Every 2 Days** (2-day cycle) | `2A` | 1 | 14 | 182 |
| **Total Seed Baseline** | **15 Task Definitions** | **15** | **37** | **481 / year** |

---

## 3. Core Scheduling Rules & Constraints

1. **1-Year Planning Horizon (`SR-1`)**: Generate and maintain scheduled occurrences across 365 days (52-53 weeks) starting from the configured start date.
2. **No Duplicate / Cooldown Enforcement (`SR-2`)**:
   - An `every_4_weeks` task **must not** occur more than once inside any rolling 28-day window (`date_i - date_{i-1} >= 28` days from its prior completed or scheduled occurrence).
   - A `monthly` (calendar-monthly) task **must not** occur more than once within the same calendar month and must satisfy a minimum cooldown gap (default: `21` days, configurable).
   - Weekly tasks occur once per 7-day cycle window; biweekly tasks once per 14-day window; no task ID may appear twice on the same day.
3. **4-Week / Monthly Overlap Prevention (`SR-3`)**:
   - **Hard Rule**: Never place two 4-week/monthly tasks on the same day automatically.
   - **Isolation Rule**: Avoid placing weekly or every-2-day tasks on any day occupied by a 4-week/monthly task. With 14 `2A` days + 11 four-week days = 25 days out of 28, four-week tasks fit on non-`2A`, non-weekly days with zero overlap in the baseline catalog. If user-added tasks exceed available capacity, co-occurrence is minimized via high penalty and flagged clearly.
4. **Anti-Bunching & Load Distribution (`SR-4`)**:
   - Distribute tasks evenly across days and weeks using a quadratic daily load penalty (`sum(weight)^2`) to avoid clustering tasks on single days.
   - Spread same-prefix / same-class tasks (e.g., `1E1`-`1E4`) across the cycle rather than placing them consecutively.
   - Support an optional **Effort Weight** (`1-5`, default `1`) per task so load balancing and gradients reflect real effort.
5. **Immutable Past & Pinning (`SR-5`)**:
   - Historical occurrences (`completed`, `skipped`, or earlier than the rebalancing `startDate`) are never altered during automatic rebalancing.
   - User-moved occurrences can remain `pinned` so automatic rebalances route around them.

---

## 4. Detailed Feature Set

### Feature 1: Automated 1-Year Schedule Generator & Constraint Solver
- **F1.1**: Generates a full 1-year schedule from the 15 seed tasks on first launch.
- **F1.2**: Strictly enforces `SR-2` cooldown/no-duplicate rules, `SR-3` 4-week non-overlap and isolation, and `SR-4` anti-bunching optimization.
- **F1.3**: Provides a **"Rebalance Future"** action from today (or a selected effective date) with before/after load summary and undo capability.

### Feature 2: Task Labeling, Editing & Class Management UI
- **F2.1**: Dedicated **Task & Class Manager** drawer/panel showing all tasks grouped or filterable by Class (first character).
- **F2.2**: Editable fields per task:
  - Task Code (first character auto-derives `classCode`)
  - Human-readable **Label / Title** & **Notes**
  - **Cadence** (`Every N Days`, `Weekly`, `Biweekly`, `Every 4 Weeks`, `Calendar Monthly`)
  - **Effort Weight** (`1-5` scale)
  - **Skip Policy** (`Skip this cycle & smooth load` vs. `Reschedule soonest`)
  - **Active / Paused** toggle
- **F2.3**: **Class Metadata Editor** to set human-readable names and accent colors for each Class (`1`, `2`, etc.).

### Feature 3: Interactive Weekly Calendar & Move Controls
- **F3.1**: **Weekly Calendar View** (7-day columns, configurable Mon/Sun week start, Previous/Next Week, Today, and Jump-to-Date).
- **F3.2**: **1-Year Overview Strip (52-Week Heatmap)** at the top for instant visual scanning and one-click navigation to any week of the year.
- **F3.3**: Task cards display Task Code, Label, Class badge, Cadence tag, Effort weight, Status (`pending`, `completed`, `skipped`, `pinned`), and quick actions (**Complete**, **Skip**, **Move**, **Pin/Unpin**).
- **F3.4**: **Move Tasks (Drag-and-Drop + Accessible Date Picker)**:
  - Drag a task onto another day in the same week or use **"Move to Date"** to move across any week in the 1-year window.
  - Real-time drop validation classifies candidate days as **Optimal**, **Soft Warning** (shares day with another task), or **Constraint Conflict** (violates 28-day cooldown or overlaps another 4-week task) with clear explanations.
  - Supports **"Move this occurrence only (pin)"** vs. **"Move & rebalance future cadence from here"**.

### Feature 4: Workload Gradient UI/UX (Day & Week Load Heatmap)
- **F4.1**: **Daily Load Gradient**: Each day column header and overview cell renders a continuous color gradient (emerald -> teal -> amber -> coral/rose) based on daily task count and total effort points.
- **F4.2**: **Weekly Load Gradient**: Each week displays a summary load gradient bar and breakdown (total occurrences, effort points, 4-week count, weekly count, 2-day count).
- **F4.3**: Pairs every color gradient with explicit numeric load badges (e.g., `2 tasks • 3 pts`) for accessibility.

### Feature 5: Dynamic Task Addition & Auto-Rebalancing
- **F5.1**: **"Add New Task"** dialog capturing Task Code (first char = Class), Label, Cadence (e.g., Biweekly), Effort Weight, Skip Policy, and **Effective Start Date**.
- **F5.2**: Automatically freezes dates before `Start Date` and **dynamically rebalances all future unpinned tasks** across `[Start Date, Horizon End]` to absorb the new task smoothly without duplicates or 4-week bunching.
- **F5.3**: Shows an actionable confirmation banner summarizing shifted tasks and offering one-click **Undo**.

### Feature 6: Task Completion & Skip-Triggered Rebalancing
- **F6.1**: **Mark Accomplished**:
  - One-click completion saves `completedAt` timestamp and optional note directly in Chrome IndexedDB.
  - Completed items remain visible on historical and current calendar dates with clear completed styling.
  - Anchors the task's cooldown calculation (`lastCompletedDate`) for future occurrences.
- **F6.2**: **Skip Task + Future Rebalancing**:
  - Skipping an occurrence records `status = "skipped"` and `skippedAt` in IndexedDB history and automatically **rebalances the future window** (`[skipDate + 1, Horizon End]`).
  - Supports both *Skip this cycle & smooth surrounding load* and *Reschedule missed task into soonest valid slot*.

### Feature 7: Chrome Local Persistence, Export/Import & Undo
- **F7.1**: Uses **Chrome IndexedDB** (via Dexie.js) with schema versioning to store task definitions, class metadata, 1-year occurrences, completion/skip logs, and app preferences.
- **F7.2**: **JSON Export / Import** allows full backup/restore across profiles or devices, plus **Reset to Seed Schedule**.
- **F7.3**: **Undo History**: Supports reverting recent schedule mutations (move, add, skip, rebalance).

### Feature 8: Filtering & Search
- **F8.1**: Filter weekly calendar and annual overview by **Class** (first char), **Cadence**, **Status**, or keyword search across Task Code and Label.

---

## 5. Logical Data Model

```text
ClassMetadata
- classCode: string (PK, 1 char, e.g., "1", "2")
- name: string
- colorHex: string

TaskDefinition
- id: string (PK, e.g., "1A1", "2A")
- classCode: string (derived from id[0])
- label: string
- notes: string
- cadenceType: "every_n_days" | "weekly" | "biweekly" | "every_4_weeks" | "monthly"
- intervalDays: number (2, 7, 14, 28, or 30)
- effortWeight: number (1..5, default 1)
- skipPolicy: "skip_cycle" | "reschedule_soonest"
- startDate: ISO date (YYYY-MM-DD)
- isActive: boolean

TaskOccurrence
- occurrenceId: string (PK)
- taskId: string (FK -> TaskDefinition.id)
- scheduledDate: ISO date (YYYY-MM-DD)
- originalDate: ISO date (YYYY-MM-DD)
- status: "pending" | "completed" | "skipped"
- isPinned: boolean
- completedAt?: ISO datetime
- skippedAt?: ISO datetime
- note?: string
```

---

## 6. Non-Functional Requirements & Acceptance Criteria
- **Offline & Zero-Server**: Runs 100% locally in Chrome with zero network dependency.
- **Performance**: Full 365-day generation and dynamic rebalancing completes in **< 100 ms**.
- **Verification**:
  1. Initial 1-year seed schedule produces zero 4-week overlaps on any single day and zero 4-week duplicate occurrences within any rolling 28-day window.
  2. Daily and weekly load gradients update dynamically across the weekly view and 52-week heatmap.
  3. Editing task labels or class names updates all occurrences and persists across browser reloads.
  4. Adding a biweekly task from a chosen start date preserves earlier dates and smoothly rebalances future occurrences.
  5. Completing a task persists in IndexedDB; skipping a task logs history and rebalances the future window.
