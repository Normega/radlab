// Smooth ground lines. Control points are fractions of the picture, so a line keeps its shape at any size.

// y for any x, eased through the points and never past them (monotone between neighbours).
export function curve(points, w = 1, h = 1) {
  const p = points.map(([x, y]) => [x * w, y * h])
  const n = p.length
  const slope = p.map((_, i) => {
    if (i === 0) return (p[1][1] - p[0][1]) / (p[1][0] - p[0][0])
    if (i === n - 1) return (p[i][1] - p[i - 1][1]) / (p[i][0] - p[i - 1][0])
    const a = (p[i][1] - p[i - 1][1]) / (p[i][0] - p[i - 1][0])
    const b = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0])
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  return (x) => {
    if (x <= p[0][0]) return p[0][1] + slope[0] * (x - p[0][0]) * 0.5
    if (x >= p[n - 1][0]) return p[n - 1][1] + slope[n - 1] * (x - p[n - 1][0]) * 0.5
    let i = 0
    while (x > p[i + 1][0]) i++
    const d = p[i + 1][0] - p[i][0]
    const t = (x - p[i][0]) / d
    const t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * d * slope[i]
      + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * d * slope[i + 1]
  }
}

// Points along a smooth line through the given points (for paths, strings and wires).
export function spline(pts, per = 12) {
  const out = []
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t
      out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)))
    }
  }
  out.push(pts.at(-1))
  return out
}

// A slack string from a to b.
export function sag(a, b, by, n = 18) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + by * 4 * t * (1 - t)]
  })
}
