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

<!-- impeccable:design-map -->
Name: Recurring Schedule
Colors: primary: primary-light #0f6b5e; tertiary: success #0f7a56; neutral: canvas-light #f2f4f3; primary: primary-hover-light #0b564b; primary: primary-soft-light #e2f1ee (+21 more in the sidecar)
Fonts: IBM Plex Sans (display, headline, title, body, label); IBM Plex Mono (mono)
Type sizes: display 1.5rem, headline 1.25rem, title 1rem, body 0.875rem, label 0.6875rem, mono 0.75rem
Spacing: xs 4px, sm 8px, md 12px, lg 16px, xl 24px
Radius: segment 2px, sm 6px, md 8px, lg 12px, xl 16px, pill 9999px
North Star: "The Quiet Almanac"
Rules:
- The Category Dot Rule. User-defined category colors appear only as pure solid circular avatars (`CategoryCircle`, no letters, 16px–40px with subtle inner ring) paired with category-tinted `CategoryBadge` pills (`hideDot` when paired with `CategoryCircle`)—never as heavy 4px left-stripe card borders that fracture horizontal alignment.
- The Single Semantic Source Rule. Every component consumes `--rs-*` custom properties (`light-dark()` with explicit `[data-theme="dark"]` and `prefers-color-scheme` fallbacks).
- The Tabular Almanac Rule. All capacity counters, dates, point totals, chart axes, and calendar numbers apply `font-variant-numeric: tabular-nums` so vertical columns stay rock-steady when toggling filters or weeks.
- The Zero Nested Card Rule. Containers inside a panel communicate grouping through whitespace, subtle background shifts, or single 1px hairline dividers (`border-t` / `divide-y`)—never by nesting bordered shadowed cards inside bordered shadowed cards.
- The One Horizontal Owner Rule. Assign at most one horizontal gesture owner per screen using native browser mechanics: OS History API edge-swipe back on `MobilePageShell`, CSS Scroll Snap rows (`SwipeActionRow`) in `Today`/`Catch-Up`, and 3-pane scroll-snap paging (`SwipePeriodPager`) in `Week`/`Month`/`MoveMiniCalendar`—always preserving WCAG 2.5.1 tap and keyboard controls.
Elevation:
- Shadow Vocabulary:
- Top-layer Modals: Native <dialog> backdrops dim softly (--rs-backdrop) and transition via @starting-style, allow-discrete, and overlay (with a JS exit fallback for browsers without top-layer exit transitions).
Don't:
- Don't use `!important` dark-mode Tailwind overrides, `Inter`, indigo/violet clichés, or warm cream/beige page canvases.
- Don't apply `border-l-4` or thick `borderLeftWidth` left-stripe side-tab borders on cards or list rows.
- Don't nest bordered shadowed mini-cards inside outer bordered cards.
- Don't use bare `focus:outline-none` on interactive controls without providing a `:focus-visible` ring.
- Don't communicate active tab state, overload, or status using color alone—always pair with shape, divider, text, or accessible `aria-*` semantics.
- Don't emit duplicate primary CTA buttons (such as multiple visible `Add task` triggers in Plan mode).
- Don't intercept OS edge-swipes with custom `touchmove`/`translate3d` transforms or layer competing horizontal swipes (such as whole-screen tab swiping) on the same view.
Components (19): Primary Button (`.rs-btn-primary`), Secondary Button (`.rs-btn-secondary`), Ghost Button (`.rs-btn-ghost`), Done Button (`.rs-btn-done`), Danger Button (`.rs-btn-danger`), Input Field (`.rs-input`), EffortGauge (Signature Component), CategoryCircle & CategoryBadge, Navigation Tabs, NativeDialog & MobilePageShell, SwipeActionRow & SwipePeriodPager (+7 more in DESIGN.md)
Full: .impeccable/design-full.md (read a section when you need its detail)
