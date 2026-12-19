---
name: Night Crew — Autonomous Overnight Remediation
description: Editorial warm-obsidian console and landing experience for overnight branch-isolated tech-debt remediation.
colors:
  brand-amber: "oklch(0.76 0.145 65)"
  signal-pass: "oklch(0.70 0.135 155)"
  signal-fail: "oklch(0.63 0.175 25)"
  canvas-obsidian: "oklch(0.13 0.008 260)"
  surface-sidebar: "oklch(0.148 0.008 260)"
  surface-card: "oklch(0.168 0.009 260)"
  surface-terminal: "oklch(0.105 0.007 260)"
  surface-accent: "oklch(0.225 0.01 260)"
  border-graphite: "oklch(0.255 0.01 260)"
  text-alabaster: "oklch(0.95 0.006 85)"
  text-stone: "oklch(0.67 0.012 260)"
typography:
  display:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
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
    letterSpacing: "0em"
  label:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
  caption:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
  micro:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "10px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.04em"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.brand-amber}"
    textColor: "{colors.canvas-obsidian}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "32px"
  button-destructive:
    backgroundColor: "{colors.signal-fail}"
    textColor: "{colors.text-alabaster}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "32px"
  button-outline:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-alabaster}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "32px"
  card-panel:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-alabaster}"
    rounded: "{rounded.lg}"
    padding: "16px"
---

# Design System: Night Crew — Autonomous Overnight Remediation

## Overview

**Creative North Star: "The Night-Shift Bench"**

Night Crew separates its public product entry (`/`) from its operational workspace (`/overview` and focused sub-routes). Instead of generic blue-navy AI dark themes and cyan/green badge walls, the system pairs neutral obsidian-graphite surfaces with a warm amber lamp accent and hairline structural dividers (`divide-x`, `divide-y`).

Every workspace page owns one job without repeating widgets from sibling routes, and all copy speaks in direct developer terms with zero internal specification jargon.

**Key Characteristics:**
- Warm obsidian dark canvas (`oklch(0.13 0.008 260)`) with neutral graphite panels and `1px` dividers
- Warm Amber (`oklch(0.76 0.145 65)`) primary brand accent paired with restrained sage emerald for verified gates and terracotta for kills
- Distinct public Landing Page (`/`) decoupled from the left-rail operational shell
- `IBM Plex Sans` for editorial prose paired with `JetBrains Mono` (`tabular-nums`) strictly for code, timestamps, and metrics

## Colors

### Primary
- **Brand Amber** (`oklch(0.76 0.145 65)`): Primary CTAs (`Open Workspace`, `Start Shift`), active stage indicators, and focus-visible outlines.

### Secondary
- **Signal Pass** (`oklch(0.70 0.135 155)`): Verified Quality Gate verdicts, ready pull requests, and `Resume From Checkpoint`.
- **Signal Fail** (`oklch(0.63 0.175 25)`): `Pull the Plug` kill action, halted stage indicators, and baseline failing gates.

### Neutral
- **Canvas Obsidian** (`oklch(0.13 0.008 260)`), **Surface Sidebar** (`oklch(0.148 0.008 260)`), **Surface Card** (`oklch(0.168 0.009 260)`), **Surface Terminal** (`oklch(0.105 0.007 260)`), **Border Graphite** (`oklch(0.255 0.01 260)`), **Text Alabaster** (`oklch(0.95 0.006 85)`), and **Text Stone** (`oklch(0.67 0.012 260)`).

### Named Rules
**The Zero-Neon Rule.** Never use saturated cyan, purple gradients, or multi-color badge clutter on resting surfaces; reserve color strictly for primary actions and verified pass/fail outcomes.

## Typography

**Display Font:** `IBM Plex Sans`
**Body Font:** `IBM Plex Sans`
**Label/Mono Font:** `JetBrains Mono`

### Hierarchy
- **Display** (`600`, `3rem`, `1.12` line-height, `-0.025em`): Landing page hero headline.
- **Headline** (`600`, `1.5rem`, `1.25` line-height, `-0.02em`): Section and workspace page titles.
- **Title** (`600`, `1rem`, `1.35` line-height): Panel headers.
- **Body** (`400`, `0.875rem`, `1.5` line-height): Explanations and diff summaries.
- **Label / Caption / Micro** (`500–600`, `12px` / `11px` / `10px`, `JetBrains Mono`): Timestamps, rules, branches, and compact sidebar counters.

## Layout

`/` renders a clean full-width landing layout with a minimal top bar. Workspace routes (`/overview`, `/pipeline`, `/recovery`, `/quality-gate`, `/logs`, `/report`, `/settings`) render inside a sticky `240px` (`w-60`) left navigation rail on `lg` (`1024px+`) and a mobile `Sheet` drawer on smaller viewports (`375px+`).

## Elevation & Depth

Surfaces stay flat by default using tonal stepping (`Terminal` recessed inside `Card` on `Obsidian`) and `1px` hairline `divide-x` / `divide-y` grids rather than drop shadows or nested boxes.

## Shapes

`6px` (`md`) on buttons and inputs, `8px` (`lg`) on workspace cards and navigation pills, and `4px` (`sm`) on inline monospace tags.

## Components

- **Buttons:** Amber primary fill (`#0E1117`-contrast obsidian text), terracotta destructive kill switch, quiet graphite outline, and ghost reset controls.
- **Navigation Rail:** Spring `layoutId` pill highlight (`stiffness: 380, damping: 32`) and concise route labels.
- **Pipeline Stepper:** 6-column horizontal `divide-x` stepper with top amber indicator bar rather than nested boxes.
- **KPI Strips & Lists:** `divide-x` / `divide-y` flat tables and lists instead of card-in-card nesting.

## Do's and Don'ts

### Do:
- **Do** keep `/` as a clean product landing page separate from the operational workspace.
- **Do** give each workspace route a single non-duplicated responsibility.
- **Do** respect `prefers-reduced-motion` via `<MotionConfig reducedMotion="user">`.

### Don't:
- **Don't** leak internal SRS IDs (`FR-*`), internal storage keys, or implementation jargon into UI copy.
- **Don't** duplicate the same widgets across overview and detail pages.
- **Don't** use emoji icons or generic blue-purple AI gradients.
