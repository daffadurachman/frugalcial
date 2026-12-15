---
name: Frugalcial
description: Open-source, zero-telemetry personal finance and behavioral budgeting app in the Forest Pulse botanical tonal system (50-950)
colors:
  forest-50: "#F3FAEE"
  forest-100: "#E3F5D6"
  forest-200: "#C5EAAB"
  forest-300: "#A0DF74"
  forest-400: "#8DDA5A"
  forest-500: "#7CD644"
  forest-600: "#58AE29"
  forest-700: "#397E18"
  forest-800: "#214F0E"
  forest-900: "#133009"
  forest-950: "#0B1D06"
  primary: "#7CD644"
  secondary: "#3FA35C"
  accent: "#AEB552"
  neutral: "#777F74"
  pine-deep: "#0B1D06"
  pine-surface: "#133009"
  matcha-bright: "#7CD644"
  matcha-pill: "#A0DF74"
  matcha-edge: "#C5EAAB"
  matcha-soft: "#E3F5D6"
  sage-canvas: "#F3FAEE"
  surface-white: "#FFFFFF"
  surface-muted: "#E7F0E2"
  border-sage: "#D6E4CF"
  ink-primary: "#0B1D06"
  ink-secondary: "#4F5A4B"
  ink-on-dark: "#FFFFFF"
  ink-on-dark-muted: "#B8CBB2"
  pulse-0: "#EEF3EB"
  pulse-1: "#7CD644"
  pulse-2: "#3FA35C"
  pulse-3: "#214F0E"
  pulse-4: "#0B1D06"
  state-normal-text: "#214F0E"
  state-caution-bar: "#E6A82E"
  state-caution-bg: "#FDF1D6"
  state-caution-text: "#6E4600"
  state-critical-bar: "#E06D3B"
  state-critical-bg: "#FDE8DF"
  state-critical-text: "#7A2809"
  state-depleted-bar: "#D64545"
  state-depleted-bg: "#FDE4E4"
  state-depleted-text: "#7F1D1D"
typography:
  display:
    fontFamily: "'Inter', system-ui, -apple-system, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.025em"
    fontFeature: "'tnum' 1"
  headline:
    fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.005em"
  body:
    fontFamily: "'Inter', system-ui, -apple-system, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.01em"
rounded:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "22px"
  xl: "28px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  xxl: "24px"
components:
  hero-pocket-card:
    backgroundColor: "{colors.pine-deep}"
    textColor: "{colors.ink-on-dark}"
    rounded: "{rounded.xl}"
    padding: "20px"
  hero-peeking-token:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "14px 18px"
  button-primary:
    backgroundColor: "{colors.pine-deep}"
    textColor: "{colors.ink-on-dark}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "12px 20px"
    height: "48px"
  card-surface:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "16px"
  nav-pill:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.pill}"
    padding: "6px 8px"
    height: "60px"
  fab-add:
    backgroundColor: "{colors.pine-deep}"
    textColor: "{colors.ink-on-dark}"
    rounded: "{rounded.pill}"
    width: "56px"
    height: "56px"
---

# Design System: Frugalcial

<!-- impeccable:design-map -->
Name: Frugalcial
Colors: forest-50 #F3FAEE, forest-100 #E3F5D6, forest-200 #C5EAAB, forest-300 #A0DF74, forest-400 #8DDA5A, forest-500 #7CD644, forest-600 #58AE29, forest-700 #397E18, forest-800 #214F0E, forest-900 #133009, forest-950 #0B1D06 (+33 more in the frontmatter)
Fonts: Inter (display, body); Plus Jakarta Sans (headline, title, label)
Spacing: xs 4px, sm 8px, md 12px, lg 16px, xl 20px, xxl 24px
Radius: xs 8px, sm 12px, md 16px, lg 22px, xl 28px, pill 9999px
North Star: "The Botanical Pocket Ledger — Forest Pulse"
Elevation:
- Touch Target Floor (>= 44x44 dp): All interactive targets (including the 32px privacy-eye visual badge inside its 44x44 hit box in src/components/TokenProgressBar.tsx and switches via src/components/BotanicalSwitch.tsx) meet >= 44x44 dp clickable bounds on both Android and Web.
- Navigation & Responsive Layout:
- Elevation: Flat resting cards rely on 1px solid #D6E4CF borders over #F3FAEE; floating shadows (0 6px 20px rgba(11, 29, 6, 0.10) and 0 12px 32px rgba(11, 29, 6, 0.16)) apply only to floating navigation chrome, snackbars, and overlay sheets.
- Android Home Widget: FrugalcialPocketWidgetProvider.kt
Map: src/ui/theme.ts
Map: app/_layout.tsx
Map: src/ui/accessibility.ts
Map: src/components/TokenProgressBar.tsx
Map: src/components/BotanicalSwitch.tsx
Full: .impeccable/design-full.md (read a section when you need its detail)
