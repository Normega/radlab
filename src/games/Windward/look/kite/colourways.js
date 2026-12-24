// Five papers for kites. Each has its own printed pattern on the deeper quarters,
// so two kites can be told apart with no colour at all.

export const COLOURWAYS = {
  rose: { deep: '#e77fa3', pale: '#f4bccd', print: 'plain', bow: '#f4bccd' },
  ochre: { deep: '#e3ac3f', pale: '#f3d894', print: 'hatch', bow: '#f3d894' },
  teal: { deep: '#55a39c', pale: '#aed5cc', print: 'dots', bow: '#aed5cc' },
  indigo: { deep: '#858ed0', pale: '#c8cdec', print: 'bands', bow: '#c8cdec' },
  moss: { deep: '#8ba65b', pale: '#c9d8a8', print: 'check', bow: '#c9d8a8' },
}
export const COLOURS = Object.keys(COLOURWAYS)
export const colourway = (name) => COLOURWAYS[name] ?? COLOURWAYS.rose

// The pattern as shapes in a `size` square: [kind, ...numbers]. Shared by the canvas and the SVG kite.
export const PRINT_SIZE = 8
export const PRINTS = {
  plain: [],
  hatch: [['line', -1, 9, 9, -1], ['line', -1, 1, 1, -1], ['line', 7, 9, 9, 7]],
  dots: [['dot', 2, 2, 1.1], ['dot', 6, 6, 1.1]],
  bands: [['line', 0, 2, 8, 2], ['line', 0, 6, 8, 6]],
  check: [['rect', 0, 0, 4, 4], ['rect', 4, 4, 4, 4]],
}
export const PRINT_ALPHA = { line: 0.55, dot: 0.62, rect: 0.27 }
