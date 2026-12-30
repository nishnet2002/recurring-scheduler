---
name: Recurring Schedule
description: The Quiet Almanac — a calm, high-contrast operational design system for 365-day recurring routine planning.
colors:
  canvas-light: "#f2f4f3"
  surface-light: "#ffffff"
  surface-subtle-light: "#eaeeec"
  border-light: "#dce2df"
  border-strong-light: "#8b9892"
  ink-light: "#141817"
  ink-secondary-light: "#434d49"
  ink-muted-light: "#56625e"
  primary-light: "#0f6b5e"
  primary-hover-light: "#0b564b"
  primary-soft-light: "#e2f1ee"
  canvas-dark: "#101312"
  surface-dark: "#171b1a"
  surface-subtle-dark: "#202624"
  border-dark: "#2c3432"
  border-strong-dark: "#5c6964"
  ink-dark: "#eef2f0"
  ink-secondary-dark: "#c2cbc7"
  ink-muted-dark: "#98a49f"
  primary-dark: "#2cc4ae"
  primary-text-dark: "#52dac5"
  primary-soft-dark: "#112d28"
  success: "#0f7a56"
  warning: "#b45309"
  danger: "#b4183b"
  info: "#0284c7"
typography:
  display:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.05em"
  mono:
    fontFamily: "IBM Plex Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  segment: "2px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary-light}"
    textColor: "{colors.surface-light}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover-light}"
  button-secondary:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  button-done:
    backgroundColor: "{colors.success}"
    textColor: "{colors.surface-light}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  input-field:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  panel-surface:
    backgroundColor: "{colors.surface-light}"
    rounded: "{rounded.lg}"
    padding: "16px"
  status-chip:
    backgroundColor: "{colors.primary-soft-light}"
    textColor: "{colors.primary-light}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
---

# Design System: Recurring Schedule

## Overview
**Creative North Star: "The Quiet Almanac"**

Recurring Schedule is a calm, durable planning instrument inspired by printed mineral-paper almanacs and botanical index cards. Rather than competing for attention with bright dashboards, thick side-tabs, or nested shadow boxes, it pairs crisp cool-mineral surfaces with disciplined hairline rules and a single grounded Deep Pine Teal accent so recurring routines feel steady, legible, and manageable across an entire year.

Light mode rests on Mineral Porcelain (`#f2f4f3`) with crisp white working sheets and Pine Ink (`#141817`) typography; dark mode flips natively via CSS custom properties and `light-dark()` onto Pine Obsidian (`#101312`) with Ivory Ink (`#eef2f0`) and luminous Teal (`#2cc4ae`) accents—never using `!important` utility overrides or harsh indigo-on-black contrast clichés.

**Key Characteristics:**
- Cool mineral paper canvas in light mode; deep pine-charcoal obsidian in dark mode.
- Zero left-stripe side-tab borders on cards; categories speak through pure solid circular avatars (`CategoryCircle`) and tinted `CategoryBadge` pills.
- Flat hairline-divided telemetry rails and lists instead of repetitive nested mini-cards.
- Discrete segmented effort meters (`EffortGauge`) acting as the product's signature visual motif.
- Self-hosted `IBM Plex Sans` and `IBM Plex Mono` fonts cached locally for 100% offline legibility.

## Colors
A restrained cool-mineral palette anchored by Deep Pine Teal, reserving saturated hues strictly for effort capacity bands, semantic status actions, and user-chosen category dots.

### Primary
- **Deep Pine Teal** (`#0f6b5e` light / `#2cc4ae` dark): Primary CTAs, active navigation state, focus rings, progress bars, and selected toggles.
- **Pine Teal Text** (`#0c5c51` light / `#52dac5` dark): High-contrast inline links, icon accents, and active tab underlines on neutral surfaces.
- **Pine Teal Soft** (`#e2f1ee` light / `#112d28` dark): Selected choice surfaces, subtle status badges, and text selection highlights.

### Neutral
- **Mineral Porcelain** (`#f2f4f3` light / `#101312` Pine Obsidian dark): Primary application canvas (deliberately cool-mineral rather than cream/beige).
- **Working Sheet** (`#ffffff` light / `#171b1a` dark): Primary card, dialog, and panel surface.
- **Subtle Trough** (`#eaeeec` light / `#202624` dark): Table/month-week headers, secondary grouped sections, and hover washes.
- **Hairline Rule** (`#dce2df` light / `#2c3432` dark): Default dividers and panel borders.
- **Control Stroke** (`#8b9892` light / `#5c6964` dark): Input outlines, secondary buttons, and segmented control borders requiring clear affordance.
- **Pine Ink / Ivory Ink** (`#141817` light / `#eef2f0` dark): Primary headings, task titles, and numeric readouts.
- **Secondary Ink** (`#434d49` light / `#c2cbc7` dark): Supporting prose, descriptions, and form labels.
- **Muted Ink** (`#56625e` light / `#98a49f` dark): Metadata, timestamps, uppercase micro-headers, and placeholders (all tuned for WCAG AA contrast).

### Semantic & Load Bands
- **Success Green** (`#0f7a56` solid light / `#16835c` dark, `#e7f5ef` / `#102a20` soft): Task completion buttons, Done history, and IndexedDB durability confirmation.
- **Warning Amber** (`#b45309` solid light / `#e3a835` dark, `#fcf2df` / `#2e200d` soft): Skip actions, vacation/blackout windows, backup nudges, and elevated capacity.
- **Danger Rose** (`#b4183b` solid light / `#d93f60` dark, `#fdedf0` / `#31141c` soft): Overdue tasks, consecutive missed streaks, destructive reset/delete controls, and heavy overload.
- **Info Sky** (`#0284c7` solid light / `#38bdf8` dark, `#e9f3fa` / `#102433` soft): Floating recurrence indicators and balanced load band tinting.
- **Year Heatmap Scale:** Five theme-aware steps (`--rs-heat-0` through `--rs-heat-4`) mapping zero, light, balanced, elevated, and heavy daily effort.

### Named Rules
**The Category Dot Rule.** User-defined category colors appear only as pure solid circular avatars (`CategoryCircle`, no letters, 16px–40px with a subtle inner ring) paired with category-tinted `CategoryBadge` pills (`hideDot` when paired with `CategoryCircle`, keeping theme ink for WCAG AA contrast)—never as heavy 4px left-stripe card borders that fracture horizontal alignment.

**The Single Semantic Source Rule.** Every component consumes `--rs-*` custom properties (`light-dark()` with explicit `[data-theme="dark"]` and `prefers-color-scheme` fallbacks). Dark mode must never rely on `!important` Tailwind class overrides.

## Typography
**Body & Headings:** `IBM Plex Sans` (variable 400–700, self-hosted `.woff2`), chosen for crisp tabular alignment, open apertures, and calm industrial clarity in dense calendars.
**Numeric & Codes:** `IBM Plex Mono` (static 400/500/600, self-hosted `.woff2`), used for task IDs, build versions, sync codes, keyboard keycaps, and date ranges.

### Hierarchy
- **Display Masthead** (600, `1.5rem` / 24px, line-height `1.2`, tracking `-0.02em`, `text-wrap: balance`): Primary `Today` view date heading on tablet and desktop viewports (`1.25rem` on narrow mobile).
- **Headline / Page Heading** (600, `1.25rem` / 20px, line-height `1.25`, tracking `-0.015em`, `text-wrap: balance`): Current period headings and compact mobile mastheads.
- **Modal / Section Title** (600, `1rem` / 16px, line-height `1.35`, tracking `-0.01em`): Dialog headers, day column dates, and card headings.
- **Body / Task Label** (400–600, `0.875rem` / 14px, line-height `1.5`, `text-wrap: pretty`): Task titles, prose guidance, and default desktop controls (`16px` on mobile form inputs to prevent iOS zoom).
- **Compact UI / Actions** (500–600, `0.75rem` / 12px, line-height `1.4`): Secondary buttons, metadata rows, and calendar chips.
- **Micro-Label / Header** (600, `0.6875rem` / 11px minimum, line-height `1.3`, tracking `0.05em`, uppercase): Section kickers, telemetry labels, legend ticks, and badge text. Never render UI copy smaller than 11px.

### Named Rules
**The Tabular Almanac Rule.** All capacity counters, dates, point totals, chart axes, and calendar numbers apply `font-variant-numeric: tabular-nums` so vertical columns stay rock-steady when toggling filters or weeks.

## Layout
A full-bleed responsive shell centered at `max-w-[1440px]` with `12px` mobile / `24px` desktop horizontal gutters.
- **Header & Navigation:** Sticky frosted top bar (`var(--rs-header-glass)`) pairing the brand mark, segmented `Today | Plan` switch, primary `Add Task` trigger, and icon utilities. Mobile adds a bottom quick navigation bar with safe-area padding.
- **Plan Toolbar:** Single-row view tab bar (`Week`, `Month`, `Tasks`, `Overview`) with an accessible underline shape indicator (`::after`), inline `EffortGauge` summary, `Categories` trigger, and filter chips.
- **Telemetry & Summary Strips:** Single hairline-divided containers (`divide-y` / `divide-x`) replace grids of detached mini-cards in `PeriodSnapshotStrip`, `App` overview summary, and `TaskDetailDrawer`.
- **Breakpoints:** Mobile `<768px` (`useIsMobile`: full-page `MobilePageShell` routes for modals/drawers, `min-h-svh`), Tablet `768px–1023px`, Desktop `≥1024px` (7-column week grid, centered top-layer `<dialog>` modals and right-anchored slide-over drawers).

## Elevation & Depth
Flat-by-default almanac aesthetic relying on tonal plane shifts and crisp 1px hairline borders rather than floating card stacks.
- **Shadow Vocabulary:**
  - `--rs-shadow-xs`: `0 1px 2px rgb(16 24 23 / 0.05)` (light) / `rgb(0 0 0 / 0.3)` (dark) — subtle grounding on `.rs-panel` sheets and primary buttons.
  - `--rs-shadow-sm`: `0 2px 8px -2px rgb(16 24 23 / 0.08), 0 1px 2px rgb(16 24 23 / 0.04)` — skip link and elevated popovers.
  - `--rs-shadow-lg`: `0 12px 32px -8px rgb(16 24 23 / 0.16), 0 4px 10px -4px rgb(16 24 23 / 0.08)` — dropdown menus, PWA update banner, and error boundary card.
- **Top-layer Modals:** Native `<dialog>` backdrops dim softly (`--rs-backdrop`) and transition via `@starting-style`, `allow-discrete`, and `overlay` (with a JS exit fallback for browsers without top-layer exit transitions).

### Named Rules
**The Zero Nested Card Rule.** Containers inside a panel communicate grouping through whitespace, subtle background shifts, or single 1px hairline dividers (`border-t` / `divide-y`)—never by nesting bordered shadowed cards inside bordered shadowed cards.

## Shapes
Clean architectural rounding paired with full pills exclusively for compact tags and status badges:
- **Gauge segments:** Crisp micro-rectangles (`2px` radius) inside `EffortGauge`.
- **Inline buttons / inputs / tabs:** Moderately rounded (`8px` radius, `6px` for tiny inline actions).
- **Cards, modals, and list containers:** Quiet sheet corners (`12px` radius; `16px` on top-layer dialog shells and error cards).
- **Category pills, status badges, and dots:** Full pill (`9999px` radius).
- **Focus rings:** Global `2px solid var(--rs-focus-ring)` with `2px` offset applied via `:focus-visible`.

## Components
- **Primary Button (`.rs-btn-primary`):** Deep Pine Teal fill (`--rs-accent`) with high-contrast ink (`#fff` light / `#06211d` dark), `8px` radius, `8px 14px` padding, subtle active press (`scale: 0.985` when motion is allowed). Hover shifts to `--rs-accent-hover`.
- **Secondary Button (`.rs-btn-secondary`):** Working sheet fill with crisp `--rs-border-strong` stroke and primary ink. Hover washes to `--rs-surface-subtle`.
- **Ghost Button (`.rs-btn-ghost`):** Transparent until hovered (`--rs-surface-subtle`), used for dismiss icons and toolbar utilities.
- **Done Button (`.rs-btn-done`):** Solid Success Green (`--rs-success-solid`) for primary task completion confirmation; soft success variant used inside dense rows.
- **Danger Button (`.rs-btn-danger`):** Solid Danger Rose (`--rs-danger-solid`) reserved for confirmed destructive resets; soft rose tint for initial trigger buttons.
- **Input Field (`.rs-input`):** Working sheet fill, `--rs-border-strong` outline, `8px` radius, darkens outline on hover, `2px` Pine Teal focus ring on `:focus-visible`. Uses `16px` font size on mobile (`<640px`).
- **EffortGauge (Signature Component):** Discrete segmented capacity meter (`role="meter"`) rendering one pill-edged `2px`-radius block per point up to capacity (capped at 10 segments for wide budgets), colored by load band. Overflow past capacity renders a hairline divider followed by bordered/filled danger overflow pips so overload is unmistakable even without reading numbers.
- **Navigation Tabs:** Segmented `Today | Plan` top switcher plus Plan sub-tabs using a bottom hairline bar indicator (`::after`, `2px currentColor`) so active state is never color-only.
- **NativeDialog & MobilePageShell:** Top-layer `<dialog>` supporting `align="top"`, `variant="drawer"`, `closedby="any"`, and reduced-motion-safe enter/exit transitions; switches to full-height `MobilePageShell` (`min-h-svh`) on viewports `<768px` (`useIsMobile`), delegating edge-swipe back to the native OS History API alongside progressive typed View Transitions (`drill-in` / `drill-out`) on tap navigation and a non-blocking `::view-transition` overlay (`pointer-events: none`).
- **SwipeActionRow & SwipePeriodPager:** Native CSS Scroll Snap primitives (`scroll-snap-type: x mandatory`, `overscroll-behavior-x: none`) replacing custom JS drag transforms. `SwipeActionRow` powers `Today`/`Catch-Up` rows (swipe right commits Done/Undo while `Mark Done`, `Move`, and `Skip` stay directly inline on the card). `SwipePeriodPager` provides 3-pane `Prev | Current | Next` calendar paging with a `1rem` horizontal gutter between panes and `inert`/`aria-hidden` clipped preview panes across mobile `Week`, `Month`, and `MoveMiniCalendar`.

## Do's and Don'ts
### Do:
- **Do** reference `--rs-*` CSS custom properties for every surface, border, ink, accent, and status role so Light, Dark, and System modes remain unified.
- **Do** keep all UI text at or above `11px` (`0.6875rem`) and apply `tabular-nums` to dates, effort totals, and chart labels.
- **Do** express category color through pure solid circular avatars (`CategoryCircle`, no letters) paired with tinted `CategoryBadge` pills (`hideDot` when paired), and express hierarchy inside panels with `divide-y` / `divide-x` hairlines.
- **Do** use `EffortGauge` (`role="meter"`) to visualize daily and weekly effort load against target capacity.
- **Do** preserve `16px` (`text-base`) on mobile form inputs to avoid automatic browser zoom and keep touch targets comfortable (`min-h-9` to `min-h-11`).
- **Do** use native CSS Scroll Snap (`SwipeActionRow`, `SwipePeriodPager`) with one horizontal gesture owner per view and preserve WCAG 2.5.1 tap/keyboard controls (inline `Mark Done` / `Move` / `Skip`, `← Back`, `Prev`/`Next`) for every swipe action.
- **Do** keep QR code SVGs on pure `#FFFFFF` backgrounds with `#101312` modules in both themes so camera scanners always succeed.

### Don't:
- **Don't** use `!important` dark-mode Tailwind overrides, `Inter`, indigo/violet clichés, or warm cream/beige page canvases.
- **Don't** apply `border-l-4` or thick `borderLeftWidth` left-stripe side-tab borders on cards or list rows.
- **Don't** nest bordered shadowed mini-cards inside outer bordered cards.
- **Don't** use bare `focus:outline-none` on interactive controls without providing a `:focus-visible` ring.
- **Don't** communicate active tab state, overload, or status using color alone—always pair with shape, divider, text, or accessible `aria-*` semantics.
- **Don't** emit duplicate primary CTA buttons (such as multiple visible `Add task` triggers in Plan mode).
- **Don't** intercept OS edge-swipes with custom `touchmove`/`translate3d` back-drag transforms or layer conflicting whole-screen tab swipes on views that already own horizontal row or calendar gestures.
