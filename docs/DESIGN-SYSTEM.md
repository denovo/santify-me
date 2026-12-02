# Santify Me! — Visual design system

## 1. Palette

| Token | Hex | Contrast-safe use |
|---|---|---|
| `--cranberry` | `#C62828` | Primary actions, Santa clothing. White text on this passes AA (≈5.7:1). |
| `--cranberry-dark` | `#9E1F1F` | Hover/active, focus outlines on cream. |
| `--pine` | `#164A35` | Secondary controls, labels, Rudolph/Elf details. White text passes AAA. |
| `--cream` | `#FFF5E4` | Page background. Ink text passes AAA. |
| `--gold` | `#E8B44F` | Decorative only — never functional text on cream (fails contrast). Use with ink outline. |
| `--ink` | `#252525` | Body text and illustrated outlines. |
| `--snow` | `#FFFFFF` | Beards, highlights, photo frame. |

Secondary tokens derived from these: `--cream-deep` `#F3E3C8` (recessed surfaces),
`--ink-soft` `#5A5148` (supporting copy — still ≥4.5:1 on cream), `--focus` `#164A35`.

**Rule:** gold and red are decoration or large graphical elements; functional text is ink
or white-on-cranberry/pine. Selection is never indicated by colour alone — every selector
has a shape/outline change and a check mark.

## 2. Typography

- **Functional UI:** system stack —
  `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.
  No webfont download. Weights 500/600/700. Body 16px, small text 14px minimum.
- **Wordmark:** `public/art/wordmark.svg` — Toyshop Poster pairs cranberry cut-paper capitals with
  cream “ME!” lettering on a tilted pine panel. Holly, a candy cane and gold snow frame
  the lettering. Use the outlined SVG as a unit.
- **Numerals/labels on the camera frame:** letter-spaced uppercase system font, ink on cream.

## 3. Graphic language

- Bold, slightly imperfect ink outlines (`stroke-width` 4–6 in a 400-unit viewBox,
  `stroke-linecap="round"`, `stroke-linejoin="round"`).
- Flat colour fills. No gradients in artwork; the only gradient-like effects are CSS
  opacity layers for paper grain.
- Decorative stars, six-point vintage snowflakes, scalloped edges, halftone dot patches,
  retro photo corners. Decorations are separate SVG files and `aria-hidden`.
- Subtle paper grain: a tiny inline SVG `feTurbulence` data URI at ~0.035 opacity on the
  page background, disabled under `prefers-reduced-motion` only if animated (it isn't).
- No glassmorphism, no generic SaaS cards, no heavy shadows. Depth is one hard 3px ink
  offset on buttons and frames — like screen-printed ink.

## 4. Layout and spacing

- 4px spacing scale: 4, 8, 12, 16, 24, 32, 48.
- Mobile-first single column, max width 480px, generous 20px gutters.
- One-handed operation: primary shutter and primary CTA sit in the bottom third.
- Touch targets ≥44×44px; visual buttons are larger (shutter 84px).
- Square camera preview fills available width, framed by an illustrated SVG border.
- Landscape: preview is capped at `min(64vh, 520px)` so controls stay reachable.

## 5. Components and states

| Element | Rest | Hover/focus | Active/pressed |
|---|---|---|---|
| Primary button | Cranberry fill, ink 3px outline, 3px hard offset shadow | Pine-dark outline, translateY(-1px) | translateY(2px), shadow collapses |
| Secondary button | Cream fill, ink outline | Cream-deep fill | translateY(2px) |
| Character tile | Cream fill, thin ink outline, mascot face | 2px outline + gold star | 4px outline + check badge + slight scale |
| Toggle chip | Snow fill, thin ink border | Pine border | Cranberry fill, white label, check glyph |
| Shutter | Snow outer ring, cranberry inner disc | Gold ring | Inner disc scales to 0.92 + flash overlay |

Focus is a 3px solid pine outline with 2px offset, visible on every interactive element,
including in high-contrast modes.

## 6. Motion

Small, purposeful, CSS-only:

- Welcome Santa: 3s wave (forearm rotation ±12°), paused under reduced motion.
- Character select: 220ms hat bounce (`translateY(-6px)` then settle).
- Capture: 140ms white flash overlay + tiny sparkle burst.
- Results: Santa thumbs-up appears with a 300ms opacity/translate transition.
- Model init: three gold stars cycling opacity (no spinner library).

`prefers-reduced-motion: reduce` removes transforms and loops but keeps opacity fades
below 150ms. The camera render loop is never delayed by decoration.

## 7. Accessibility thresholds

- WCAG 2.2 AA: body text ≥4.5:1, large text ≥3:1, UI component outlines ≥3:1.
- Screen-reader-only text for every SVG; decorative SVGs use `aria-hidden="true"`.
- `aria-live="polite"` region announces: model loading, camera ready, face found/lost,
  capture taken, download started, errors.
- Visible labels, not placeholders alone; controls have explicit `aria-label` where the
  visual label is an icon.
