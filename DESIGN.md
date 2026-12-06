---
name: CV-Interview AI — Technical Editorial Precision
description: High-contrast, sharp-edged technical career preparation platform for Vietnamese IT candidates (Intern, Fresher, Junior).
colors:
  surface: "#FAFAFA"
  surface-elevated: "#FFFFFF"
  border: "#E4E4E7"
  border-strong: "#18181B"
  primary: "#09090B"
  on-primary: "#FFFFFF"
  secondary: "#52525B"
  accent: "#059669"
  accent-hover: "#047857"
  accent-soft: "#ECFDF5"
  danger: "#DC2626"
  danger-soft: "#FEF2F2"
  warning: "#D97706"
  warning-soft: "#FFFBEB"
typography:
  headline-display:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: -0.025em
  headline-lg:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.02em
  headline-md:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.35
  body-md:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.6
  label-sm:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.4
rounded:
  none: 0px
  sharp: 2px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
  2xl: 64px
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sharp}"
    padding: 12px
  button-dark:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sharp}"
    padding: 12px
  card-panel:
    backgroundColor: "{colors.surface-elevated}"
    rounded: "{rounded.sharp}"
    padding: 24px
---

# CV-Interview AI Design System

## Overview
A sharp, high-contrast editorial-technical interface built for Vietnamese IT students and junior engineers preparing for CV screening and technical interviews. The interface feels like an engineering diagnostic instrument — transparent, honest, and fast — never like a generic AI chatbot or purple gradient SaaS template.

## Colors
- **Surface (`#FAFAFA`) & Elevated Surface (`#FFFFFF`):** Crisp neutral canvas that keeps Vietnamese diacritics, code terms, and rubric tables effortless to scan.
- **Primary Ink (`#09090B`) & Secondary Ink (`#52525B`):** WCAG AA/AAA text hierarchy.
- **Signal Emerald (`#059669`):** Sole locked brand accent for primary CTAs, verified scores, and active states. Strictly no purple, violet, indigo, or multi-color gradients.
- **Semantic Status:** Danger (`#DC2626`) for missing required skills / validation errors; Warning (`#D97706`) for locked JDs or partial sessions.

## Typography
- **Primary UI (`Be Vietnam Pro`):** Clean geometric sans with native Vietnamese diacritic clarity.
- **Technical / Data (`JetBrains Mono`):** Exclusively for BARS scores (`4/5`), rubric weights (`25%`), quota counters (`5/5`), version tags (`v1`, `v2`), and status codes.

## Layout
- Single-line top navigation (`64px` height, `max-w-7xl mx-auto`).
- Hero fits cleanly above the fold (`min-h-[calc(100dvh-64px)]` without excessive top padding), pairing crisp editorial headline + live interactive static sample report preview (`FR-G01`) without fake-div slop.
- Explicit mobile collapse (`grid-cols-1 lg:grid-cols-12`) across all sections.

## Elevation & Depth
- Flat structural depth using crisp `1px solid #E4E4E7` borders and high-contrast `1px solid #09090B` active/focus states, paired with subtle tactile `active:scale-[0.98]` feedback. No blurry drop shadows or glassmorphism.

## Shapes
- **Shape Consistency Lock:** Sharp `2px` (`rounded-[2px]`) across all buttons, inputs, panels, modals, and tags.

## Components
- **Buttons:** Single-line labels (no desktop wrapping), WCAG AA contrast verified, `@phosphor-icons/react` glyphs only.
- **Forms:** Label strictly above input, helper text / inline error strictly below input, never placeholder-as-label.
- **States:** Skeleton loading matching final card layout, composed empty states with clear action, inline form validation from shared Zod schemas.

## Do's and Don'ts
- Do keep one accent color (`#059669`) across the entire app.
- Do use `@phosphor-icons/react` with consistent `weight="regular"` / `1.5` stroke feel; never use emojis in UI chrome.
- Don't use purple/indigo gradients, glassmorphism blur traps, or generic `rounded-md` everywhere.
- Don't let Guest pages trigger any database or LLM network requests (`FR-G01`).
