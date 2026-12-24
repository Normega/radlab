import { INK, CREAM, PENCIL, PLUM, TRACING, HOURS, STOCKS, RANKS, SHADOWS } from '../paper/index.js'
import { COLOURWAYS, COLOURS } from '../kite/colourways.js'

// The look's fixed values, for code that draws. CSS reads the same ones as --ww-* on .ww.
export const tokens = {
  ink: INK, cream: CREAM, pencil: PENCIL, plum: PLUM, tracing: TRACING,
  hours: HOURS, stocks: STOCKS, ranks: RANKS, shadows: SHADOWS,
  colourways: COLOURWAYS, colours: COLOURS,
  font: {
    serif: "'Fraunces', Georgia, 'Times New Roman', serif",
    sans: "'Atkinson Hyperlegible', system-ui, -apple-system, 'Segoe UI', sans-serif",
    mono: "'IBM Plex Mono', ui-monospace, Menlo, Consolas, monospace",
  },
  stepMs: 1000 / 12,
  minTarget: 48,
}
