// The line of kites on the hill: how many are drawn for a hill total, and where.
// Up to 20 it is one kite a round. After that it goes on growing, more slowly, so 1,000 still fits.

export const ONE_EACH = 20
const FULL = 88

export function drawnFor(total) {
  const n = Math.max(0, Math.floor(total || 0))
  if (n <= ONE_EACH) return n
  const f = Math.log(n / ONE_EACH) / Math.log(1000 / ONE_EACH)
  return Math.round(ONE_EACH + (FULL - ONE_EACH) * Math.min(1.12, f))
}

// How many strings are up. One goes up when the others are full.
export const stringsFor = (n) => (n <= 0 ? 0 : n <= 5 ? 1 : n <= 11 ? 2 : n <= 20 ? 3 : Math.min(8, 3 + Math.ceil((n - 20) / 14)))

const lengthsOf = (pts) => pts.reduce((out, p, i) => [...out, i ? out[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0], [])
function along(pts, lens, d) {
  let i = 1
  while (i < pts.length - 1 && lens[i] < d) i++
  const t = Math.min(1, (d - lens[i - 1]) / (lens[i] - lens[i - 1] || 1))
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]
}

// Strings fanned from one pole and bent over by one wind, with the kites spaced evenly along them.
// box: { x, y, w, h }, the open sky; foot: the top of the pole [x, y].
// Returns { strings: [points], kites: [{ x, y, size, turn, i }], n }, far kites first.
export function hillLine(total, box, foot) {
  const n = drawnFor(total)
  const many = stringsFor(n)
  if (!many) return { strings: [], kites: [], n }
  const tall = foot[1] - box.y
  const wide = [foot[0] - box.x, box.x + box.w - foot[0]]
  const [from, to] = many === 1 ? [56, 56] : many === 2 ? [118, 38] : many === 3 ? [142, 28] : [158, 20]
  const lines = Array.from({ length: many }, (_, s) => {
    const deg = many === 1 ? from : from + ((to - from) * s) / (many - 1)
    const bend = many === 1 ? 26 : 12 + 24 * Math.sin((deg * Math.PI) / 180)
    const pts = Array.from({ length: 33 }, (_, i) => {
      const t = i / 32, a = ((deg + bend * (1 - 1.6 * t)) * Math.PI) / 180, c = Math.cos(a)
      return [foot[0] + c * wide[c < 0 ? 0 : 1] * t * 0.97, foot[1] - Math.sin(a) * tall * t * (many === 1 ? 0.9 : 1)]
    })
    const lens = lengthsOf(pts)
    return { deg, pts, lens, len: lens.at(-1) }
  })
  // the first stretch of every string stays bare, so the pole can be seen
  const bare = many > 4 ? 0.3 : 0.36
  const room = lines.reduce((sum, l) => sum + l.len * (1 - bare), 0)
  const unit = Math.min(box.w * 0.2, box.h * 0.42)
  const gap = room / n
  const size = n === 1 ? unit * 1.1 : Math.min(unit * [1, 0.86, 0.72][Math.min(2, many - 1)], Math.max(unit * 0.24, gap * 1.12))

  // longer strings carry more; what is left over goes to the ones with most space
  const share = lines.map((l) => Math.floor((n * l.len * (1 - bare)) / room))
  while (share.reduce((a, b) => a + b, 0) < n) {
    const s = lines.map((l, i) => l.len * (1 - bare) / (share[i] + 1)).reduce((best, v, i, all) => (v > all[best] ? i : best), 0)
    share[s]++
  }
  const strings = [], kites = []
  let id = 0
  lines.forEach((l, s) => {
    const count = share[s]
    if (!count) return
    const first = l.len * bare, step = (l.len - first) / Math.max(1, count - (many > 4 && s % 2 ? 0.5 : 0))
    for (let i = 0; i < count; i++) {
      const d = l.len - step * i - (many > 4 && s % 2 ? step * 0.5 : 0)
      const [x, y] = along(l.pts, l.lens, Math.max(first, d))
      kites.push({ x, y, size: size * (0.88 + 0.16 * (d / l.len)), turn: ((90 - l.deg) / 90) * 0.3 + 0.12, i: id++, d })
    }
    const last = many > 4 && s % 2 ? l.len - step * 0.5 : l.len
    strings.push([...l.pts.filter((_, i) => l.lens[i] < last), along(l.pts, l.lens, last)])
  })
  kites.sort((p, q) => q.d - p.d)
  return { strings, kites, n }
}
