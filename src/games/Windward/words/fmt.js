// Small formatters the lines share. Pure. Times come in as whole milliseconds.

export const secs = (ms) => (Math.round(ms / 100) / 10).toFixed(1)
// plan numbers read as the cards write them: 5, 0.5, 3.2
export const plain = (ms) => String(Math.round(ms / 100) / 10)
export const whole = (p) => p.rest + p.in + p.pause + p.out

// A shown value never contradicts the mark beside it. `least` means the rule is
// "v or more"; otherwise the rule is "up to v". Units are tenths.
export function shown(value, limit, least) {
  const v = Math.round(value * 10)
  const t = Math.round(limit * 10)
  const met = least ? value >= limit : value <= limit
  let out = v
  if (least && !met) out = Math.min(v, t - 1)
  if (least && met) out = Math.max(v, t)
  if (!least && !met) out = Math.max(v, t + 1)
  if (!least && met) out = Math.min(v, t)
  return (out / 10).toFixed(1)
}

export const rounds = (n) => (n === 1 ? '1 round' : `${n.toLocaleString('en-CA')} rounds`)
export const kites = (n) => (n === 1 ? '1 kite' : `${n} kites`)
export const times = (n) => (n === 1 ? 'once' : `${n} times`)
export const list = (items) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

export const fill = (text, data) => text.replace(/\{(\w+)\}/g, (all, key) => (data[key] === undefined ? all : String(data[key])))
