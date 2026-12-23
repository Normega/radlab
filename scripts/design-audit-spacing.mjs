// Every length in a spacing value, in px. Inside quotes (and in CSS) a length has a
// unit. Outside them, in a JS style object, a bare number is px: `padding: 10`,
// `gap: narrow ? 6 : 16`. The test of a ternary is not a length, so what stands
// before each `?` is dropped; so is anything read from a variable or a call.
export function spacings(value, isCss) {
  const out = []
  const unit = /(?<![\w.-])-?(\d*\.?\d+)(px|rem)\b/g
  for (const m of value.matchAll(unit)) out.push(m[2] === 'rem' ? parseFloat(m[1]) * 16 : parseFloat(m[1]))
  if (!isCss) {
    const bare = value.replace(/(['"`])(?:(?!\1).)*(?:\1|$)/g, ' ').replace(/[^?:]*\?(?!\?)/g, ' ')
    // `(` and `[` start an index or a call; `*`, `/`, `+` a calculation
    if (!/[([*/+]/.test(bare)) for (const m of bare.matchAll(/(?<![\w.])-?(\d+(?:\.\d+)?)(?![\w.%])/g)) out.push(parseFloat(m[1]))
  }
  return out
}
