---
name: "Flint Design System"
description: "An unslopped, graphite-neutral design system for the Flint desktop text and code editor, pairing quiet chrome with deliberate ember accents and IBM Plex typography."
---

## Overview

Flint is a fast, quiet desktop text and code editor built on Tauri v2, Rust, React 18, and CodeMirror 6. Following the **Unslop** craft discipline, the interface keeps chrome strictly neutral on a **Graphite** ramp so code syntax, diffs, and hex tables carry the visual weight.

- **Character:** Exact, quiet, tactile.
- **World:** Graphite stone and warm ember spark.
- **Signature:** Crisp `4px` keyboard keycaps and a restrained amber dot for modified buffers.

## Colors

All surfaces, borders, and text roles sit on a neutral **Graphite** ramp (`#141415` dark / `#FAFAFA` light). Primary actions use high-contrast neutral fills (`#EDEDED` on dark, `#171717` on light), reserving the warm **Ember** accent (`#D97706`) for modified-buffer dots, active selection highlights, and key focus moments.

```yaml
colors:
  accent: "#D97706"
  success: "#16A34A"
  warning: "#D97706"
  light:
    primary: "#171717"
    on-primary: "#FFFFFF"
    primary-container: "#2F2F31"
    on-primary-container: "#F4F4F5"
    secondary: "#525252"
    on-secondary: "#FFFFFF"
    secondary-container: "#E4E4E7"
    on-secondary-container: "#171717"
    tertiary: "#92400E"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#FEF3C7"
    on-tertiary-container: "#78350F"
    error: "#DC2626"
    on-error: "#FFFFFF"
    error-container: "#FEE2E2"
    on-error-container: "#991B1B"
    background: "#FAFAFA"
    on-background: "#171717"
    surface: "#FAFAFA"
    surface-dim: "#E4E4E7"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F4F4F5"
    surface-container: "#ECECEE"
    surface-container-high: "#E4E4E7"
    surface-container-highest: "#D4D4D8"
    on-surface: "#171717"
    surface-variant: "#E4E4E7"
    on-surface-variant: "#525252"
    outline: "#737373"
    outline-variant: "#E4E4E7"
    inverse-surface: "#171717"
    inverse-on-surface: "#FAFAFA"
    inverse-primary: "#EDEDED"
  dark:
    primary: "#EDEDED"
    on-primary: "#141415"
    primary-container: "#2A2A2D"
    on-primary-container: "#EDEDED"
    secondary: "#A1A1A6"
    on-secondary: "#141415"
    secondary-container: "#232325"
    on-secondary-container: "#EDEDED"
    tertiary: "#F59E0B"
    on-tertiary: "#141415"
    tertiary-container: "#3B280E"
    on-tertiary-container: "#FCD34D"
    error: "#E5484D"
    on-error: "#181818"
    error-container: "#3B181A"
    on-error-container: "#FCA5A5"
    background: "#141415"
    on-background: "#EDEDED"
    surface: "#141415"
    surface-dim: "#0F0F10"
    surface-bright: "#232325"
    surface-container-lowest: "#0F0F10"
    surface-container-low: "#141415"
    surface-container: "#19191B"
    surface-container-high: "#232325"
    surface-container-highest: "#2C2C2F"
    on-surface: "#EDEDED"
    surface-variant: "#232325"
    on-surface-variant: "#A1A1A6"
    outline: "#85858B"
    outline-variant: "#27272A"
    inverse-surface: "#EDEDED"
    inverse-on-surface: "#141415"
    inverse-primary: "#171717"
```

## Typography

**IBM Plex Sans** (weights 400 and 500, 600 only for rare emphasis) handles all interface labels, headings, and settings copy in sentence case—never uppercase tracked labels. **IBM Plex Mono** renders code buffers, Ripgrep matches, hex offsets, terminal output, and keyboard keycaps with `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "IBM Plex Sans"
    fontSize: 36px
    fontWeight: 500
    lineHeight: 42px
    letterSpacing: -0.4px
  display-lg-mobile:
    fontFamily: "IBM Plex Sans"
    fontSize: 28px
    fontWeight: 500
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "IBM Plex Sans"
    fontSize: 24px
    fontWeight: 500
    lineHeight: 30px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "IBM Plex Sans"
    fontSize: 18px
    fontWeight: 500
    lineHeight: 24px
    letterSpacing: 0px
  title-lg:
    fontFamily: "IBM Plex Sans"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 22px
    letterSpacing: 0px
  title-md:
    fontFamily: "IBM Plex Sans"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  body-lg:
    fontFamily: "IBM Plex Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "IBM Plex Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "IBM Plex Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "IBM Plex Sans"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "IBM Plex Sans"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-sm:
    fontFamily: "IBM Plex Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  mono-md:
    fontFamily: "IBM Plex Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "IBM Plex Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Everything sits on a strict **4px grid**. Sidebars are `256px` wide with `32px`–`36px` row heights, `8px` icon-to-label gaps, and `16px`–`24px` section spacing.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

On dark themes, depth comes strictly from Graphite surface steps (`#0F0F10` -> `#141415` -> `#19191B` -> `#232325`) and quiet `1px` hairlines—never colored glows or heavy shadows. On light themes, cards use crisp hairlines and subtle neutral elevation.

## Shapes

Radii follow nested geometry: keycaps and small tags use `4px` (`sm`), buttons and inputs use `8px` (`md`), cards use `12px` (`lg`), and panels use `16px` (`xl`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

One easing curve (`cubic-bezier(0.22, 1, 0.36, 1)`) governs all transitions—color, background, border, opacity, and transform only.

```yaml
motion:
  state-change:
    duration: 140ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
  surface-exit:
    duration: 140ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
```

## Voice & Content Strategy

- **Sentence case everywhere:** No uppercase tracked labels (`Preferences`, not `PREFERENCES`).
- **Short, literal labels:** `Quick open`, `Search`, `Save preferences`—no trailing periods on labels or buttons, no exclamation marks.
- **Quiet metadata:** Counts and shortcuts use `tabular-nums` monospace text or crisp keycaps rather than glowing pills.

## Components

- [Button](components/button.html) — `button-primary`, `button-primary-disabled`, `button-secondary`, `button-destructive`, `button-icon`, `button-icon-close`, `button-with-icon`
- [Typography](components/typography.html) — `typography-display`, `typography-headline`, `typography-body`, `typography-mono`, `typography-label`
- [Tabs](components/tabs.html) — `tabs-horizontal`, `tabs-with-icon`
- [Input Field](components/input-field.html) — `input-field-text`, `input-field-error`, `input-field-icon`
- [Card](components/card.html) — `card-elevated`, `card-action`, `card-interactive-2`
