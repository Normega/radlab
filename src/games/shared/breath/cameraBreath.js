// ── cameraBreath.js ─────────────────────────────────────────────────────────
//
// Pure, React-free code for Camera Scope (/camera-scope): breathing movement
// from an ordinary camera. No pose model, no colour signal, no video kept.
//
// The frame is cut into square tiles. Each tile holds a small reference patch
// and reports how far that patch has moved, in pixels, by least-squares optical
// flow that favours vertical movement. That extends the per-column flow in
// Wang & den Brinker 2022 (doi 10.1088/1361-6579/ac5b49), written from its
// equations. Brightness and contrast changes are fitted at the same time, so
// auto-exposure steps do not read as movement.
//
// learnWeights() then finds the tiles that breathe together. Shoulders rise on
// the in-breath, so up = inhale. Every tile's movement can be saved, so the
// choice of tiles can be redone later without a video.
//
// Tests: node src/games/shared/breath/cameraBreath.test.mjs

export const CAMERA_ALGO_VERSION = 'cam-2.0'
export const TILE_PX = 40            // on a frame whose long side is LONG_SIDE_PX
export const LONG_SIDE_PX = 640
export const MISFIT = 0.6            // frame-to-frame difference allowed, as a share of the tile's pattern
export const GRID_HZ = 10            // rate at which tile movements are stored
export const MIN_TEXTURE = 0.6       // RMS gradient (grey levels/px, camera noise removed) a tile needs

// RGBA bytes → grey 0-255 floats, into `out`.
export function toGray(rgba, out) {
  for (let i = 0, j = 0; j < out.length; i += 4, j++) {
    out[j] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]
  }
  return out
}

// The brightness plane of a camera frame (YUV bytes) → the same grey as toGray.
// full = false: video levels, 16-235, stretched to 0-255.
export function planeToGray(bytes, { offset = 0, stride }, w, h, out, full = true) {
  const k = full ? 1 : 255 / 219, b = full ? 0 : -16 * k
  for (let y = 0, j = 0; y < h; y++) for (let i = offset + y * stride, end = i + w; i < end; i++) out[j++] = k * bytes[i] + b
  return out
}

// Working size for a camera frame: long side LONG_SIDE_PX, both sides whole tiles.
export function workingSize(videoW, videoH, { longSide = LONG_SIDE_PX, tile = TILE_PX } = {}) {
  const k = longSide / Math.max(videoW, videoH)
  const round = (v) => Math.max(tile * 2, Math.round(v * k / tile) * tile)
  return { w: round(videoW), h: round(videoH) }
}

// ── Tile tracker ────────────────────────────────────────────────────────────
//
//   const tr = createTileTracker({ w, h })
//   tr.push(gray) → { up, side: Float32Array (px; + = up, + = right), ok,
//                     sideways (1 where side can be trusted), texture }
//
// Movement accumulates from the first frame. ok = 0 marks a tile with too
// little texture to track, or one that lost its patch on this frame (a jump);
// its values then stay where they were.
//
// Each tile solves for up, side, contrast and brightness together against its
// reference patch (inverse-compositional Gauss-Newton, so the 3x3 system is
// built once per reference). Sideways movement is lightly penalised: where the
// picture has only slanted edges, such as a plain shirt's shoulder line, the
// answer falls back to vertical movement, as in the paper.
export function createTileTracker({ w, h, tile = TILE_PX, maxShift = 10, maxStep = 5, maxAge = 900, iterations = 4 }) {
  const cols = Math.floor(w / tile), rows = Math.floor(h / tile)
  const n = cols * rows, px = tile * tile
  const ref = new Float32Array(w * h), GX = new Float32Array(w * h), GY = new Float32Array(w * h)
  const inv = new Float64Array(n * 9)                          // inverse normal matrix per tile
  const mean = new Float64Array(n * 3)                         // mean of gy, gx, patch
  const contrast = new Float32Array(n)
  const baseY = new Float32Array(n), baseX = new Float32Array(n)
  const dy = new Float32Array(n), dx = new Float32Array(n)     // shift from the reference, down and right
  const age = new Int32Array(n), fails = new Uint8Array(n)
  const up = new Float32Array(n), side = new Float32Array(n)
  const ok = new Uint8Array(n), usable = new Uint8Array(n)
  const texture = new Float32Array(n), sideways = new Uint8Array(n)   // sideways: has texture across as well as up
  let started = false, lost = 0

  function rekey(k, gray) {
    const c = k % cols, r = (k - c) / cols, x0 = c * tile, y0 = r * tile
    let sy = 0, sx = 0, sk = 0, yy = 0, xx = 0, kk = 0, yx = 0, yk = 0, xk = 0, cy = 0, cx = 0, py = 0, pX = 0
    const half = (tile - 1) / 2
    for (let y = y0; y < y0 + tile; y++) {
      const row = y * w, a = (y > 0 ? y - 1 : y) * w, b = (y < h - 1 ? y + 1 : y) * w
      for (let x = x0; x < x0 + tile; x++) {
        const v = gray[row + x]
        const gy = (gray[b + x] - gray[a + x]) * 0.5
        const gx = (gray[row + (x < w - 1 ? x + 1 : x)] - gray[row + (x > 0 ? x - 1 : x)]) * 0.5
        ref[row + x] = v; GY[row + x] = gy; GX[row + x] = gx
        sy += gy; sx += gx; sk += v
        yy += gy * gy; xx += gx * gx; kk += v * v; yx += gy * gx; yk += gy * v; xk += gx * v
        py += (y - y0 - half) * v; pX += (x - x0 - half) * v
        // neighbours share real texture but not camera noise
        if (x > x0) cy += gy * GY[row + x - 1]
        if (y > y0) cx += gx * GX[row - w + x]
      }
    }
    const my = sy / px, mx = sx / px, mk = sk / px
    yy -= sy * my; xx -= sx * mx; kk -= sk * mk; yx -= sy * mx; yk -= sy * mk; xk -= sx * mk
    mean[3 * k] = my; mean[3 * k + 1] = mx; mean[3 * k + 2] = mk
    cy = Math.max(0, cy / px - my * my); cx = Math.max(0, cx / px - mx * mx)
    texture[k] = Math.sqrt(cy)
    // pattern left once even shading is taken out: a blank wall has none
    contrast[k] = Math.sqrt(Math.max(0, kk - (py * py + pX * pX) / (px * (tile * tile - 1) / 12)) / px)
    usable[k] = texture[k] >= MIN_TEXTURE ? 1 : 0
    const A = yy * 1.001 + 1e-3, D = xx + 0.08 * yy + 1e-3, F = kk * 1.02 + 1e-3
    // symmetric 3x3 inverse of [[A, yx, yk], [yx, D, xk], [yk, xk, F]]
    const c00 = D * F - xk * xk, c01 = yk * xk - yx * F, c02 = yx * xk - yk * D
    const det = A * c00 + yx * c01 + yk * c02
    const q = 9 * k, id = det > 0 ? 1 / det : 0
    inv[q] = c00 * id; inv[q + 1] = c01 * id; inv[q + 2] = c02 * id
    inv[q + 3] = c01 * id; inv[q + 4] = (A * F - yk * yk) * id; inv[q + 5] = (yk * yx - A * xk) * id
    inv[q + 6] = c02 * id; inv[q + 7] = (yk * yx - A * xk) * id; inv[q + 8] = (A * D - yx * yx) * id
    if (!(det > 0)) usable[k] = 0
    const slant = yy > 0 ? yx * yx / yy / px : 0                   // across-movement that up-movement could explain
    sideways[k] = usable[k] && Math.sqrt(Math.max(0, cx - slant)) >= MIN_TEXTURE ? 1 : 0
    baseY[k] += dy[k]; baseX[k] += dx[k]; dy[k] = 0; dx[k] = 0; age[k] = 0
  }

  // One Gauss-Newton step for tile k from shift (Y, X). Leaves the step in sY,
  // sX and the RMS misfit in resid.
  let resid = 0, sY = 0, sX = 0
  function step(k, gray, Y, X) {
    const c = k % cols, r = (k - c) / cols
    const iy = Math.floor(Y), fy = Y - iy, ix = Math.floor(X), fx = X - ix
    const xa = Math.max(c * tile, -ix), xb = Math.min((c + 1) * tile, w - 1 - ix)
    const ya = Math.max(r * tile, -iy), yb = Math.min((r + 1) * tile, h - 1 - iy)
    const m = Math.max(0, xb - xa) * Math.max(0, yb - ya)
    if (m < px / 2) { resid = Infinity; sY = 0; sX = 0; return }
    const w00 = (1 - fy) * (1 - fx), w01 = (1 - fy) * fx, w10 = fy * (1 - fx), w11 = fy * fx
    let se = 0, see = 0, ey = 0, ex = 0, ek = 0
    for (let y = ya; y < yb; y++) {
      const R = y * w, A = (y + iy) * w + ix, B = A + w
      for (let x = xa; x < xb; x++) {
        const k0 = ref[R + x]
        const e = gray[A + x] * w00 + gray[A + x + 1] * w01 + gray[B + x] * w10 + gray[B + x + 1] * w11 - k0
        se += e; see += e * e
        ey += GY[R + x] * e; ex += GX[R + x] * e; ek += k0 * e
      }
    }
    const z = px / m
    const by = (ey - mean[3 * k] * se) * z, bx = (ex - mean[3 * k + 1] * se) * z, bk = (ek - mean[3 * k + 2] * se) * z
    const q = 9 * k
    const py = inv[q] * by + inv[q + 1] * bx + inv[q + 2] * bk
    const pX = inv[q + 3] * by + inv[q + 4] * bx + inv[q + 5] * bk
    const pk = inv[q + 6] * by + inv[q + 7] * bx + inv[q + 8] * bk
    sY = -py; sX = -pX
    resid = Math.sqrt(Math.max(0, (see - se * se / m) * z - (py * by + pX * bx + pk * bk)) / px)
  }

  return {
    cols, rows, n, tile, w, h, usable,
    get lost() { return lost },
    get last() { return { up, ok } },
    push(gray) {
      if (!started) {
        started = true
        for (let k = 0; k < n; k++) { rekey(k, gray); ok[k] = usable[k] }
        return { up, side, ok, sideways, texture }
      }
      lost = 0
      for (let k = 0; k < n; k++) {
        age[k]++
        if (!usable[k]) {
          ok[k] = 0
          if (age[k] >= 30) rekey(k, gray)                      // it may have gained texture
          continue
        }
        const fromY = dy[k], fromX = dx[k]
        let Y = fromY, X = fromX, good = true, last = 0
        for (let it = 0; it < iterations; it++) {
          step(k, gray, Y, X)
          if (!Number.isFinite(resid)) { good = false; break }
          const a = Math.max(-1.5, Math.min(1.5, sY)), b = Math.max(-1.5, Math.min(1.5, sX))
          Y += a; X += b; last = Math.max(Math.abs(a), Math.abs(b))
          if (Math.abs(Y - fromY) > maxStep || Math.abs(X - fromX) > maxStep) { good = false; break }
          if (last < 0.02) break
        }
        if (!good || last > 0.8 || resid > MISFIT * contrast[k]) {     // lost: start again, no movement credited
          fails[k] = age[k] <= 2 ? fails[k] + 1 : 1
          rekey(k, gray); ok[k] = 0
          if (fails[k] >= 3) { usable[k] = 0; fails[k] = 2 } else lost++   // never matches: camera noise, not a pattern
          continue
        }
        dy[k] = Y; dx[k] = X
        up[k] = -(baseY[k] + Y); side[k] = baseX[k] + X
        ok[k] = 1
        if (Math.abs(Y) > maxShift || Math.abs(X) > maxShift || age[k] > maxAge) rekey(k, gray)
      }
      return { up, side, ok, sideways, texture }
    },
  }
}

// Tiles that should show only the room: the top row and the outer columns above
// the shoulders. Their shared movement is the phone's, not the person's.
export function borderTiles(cols, rows) {
  const out = []
  const outer = Math.max(1, Math.round(cols * 0.2))
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const edge = c < outer || c >= cols - outer
    if (r === 0 || (r < rows * 0.4 && edge)) out.push(r * cols + c)
  }
  return out
}
const mid = (v) => {
  if (!v.length) return 0
  v.sort((a, b) => a - b)
  const m = v.length >> 1
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}
// One shared movement from several tiles: the middle of their positions, each
// measured from where it joined. Tiles can come and go without a step, nothing
// builds up over time, and a tile that wanders off from the rest is sent to the
// back of the queue. With too few tiles, or no agreement, the last value holds.
function createShared(n, atLeast, unit = 1) {
  const off = new Float64Array(n), joined = new Uint8Array(n)
  let total = 0, seen = false
  return {
    push(values, use) {
      const v = []
      for (let k = 0; k < n; k++) if (use[k] && joined[k]) v.push(values[k] * unit - off[k])
      if (v.length >= atLeast) {
        const m = mid(v), spread = mid(v.map(x => Math.abs(x - m)))
        if (spread < 0.3) { total = m; seen = true }
      }
      for (let k = 0; k < n; k++) {
        if (!use[k]) { joined[k] = 0; continue }
        const x = values[k] * unit
        if (!joined[k] || Math.abs(x - off[k] - total) > 0.8) { off[k] = x - total; joined[k] = 1 }
      }
      return total
    },
    get seen() { return seen },
  }
}
// push(values, ok) → how far the room has moved so far (up, in the units given)
export function createShake(border, unit = 1) {
  let shared = null, use = null
  return {
    push(values, ok) {
      if (!shared) { shared = createShared(ok.length, Math.max(4, Math.ceil(border.length / 4)), unit); use = new Uint8Array(ok.length) }
      for (const k of border) use[k] = ok[k]
      return shared.push(values, use) / unit
    },
  }
}
// How far the person has swayed sideways (px): from the tiles that can see it (a
// face, a patterned shirt), less the phone's own movement. NaN until any can.
export function createSway(isBorder) {
  const n = isBorder.length, body = createShared(n, 2), room = createShared(n, 4)
  const b = new Uint8Array(n), r = new Uint8Array(n)
  return {
    push({ side, ok, sideways }) {
      for (let k = 0; k < n; k++) { const g = ok[k] && sideways[k] ? 1 : 0; b[k] = isBorder[k] ? 0 : g; r[k] = isBorder[k] ? g : 0 }
      const x = body.push(side, b) - room.push(side, r)
      return body.seen ? x : NaN
    },
  }
}

// ── Small filters ───────────────────────────────────────────────────────────

// Forward and backward, so nothing is delayed. For whole recordings and buffers.
export function filtfilt(x, make) {
  const y = Float64Array.from(x)
  if (!y.length) return y
  let f = make(); f.reset?.(y[0])
  for (let i = 0; i < y.length; i++) y[i] = f.step(y[i])
  f = make(); f.reset?.(y[y.length - 1])
  for (let i = y.length - 1; i >= 0; i--) y[i] = f.step(y[i])
  return y
}
// The same for one biquad (createBiquad's coefficients and start-up), written out
// because the live tracker runs it on every tile once or twice a second.
function biquad0(x, high, fc, fs) {
  const w0 = 2 * Math.PI * fc / fs, cw = Math.cos(w0), al = Math.sin(w0) * Math.SQRT1_2, a0 = 1 + al
  const B0 = (high ? 1 + cw : 1 - cw) / 2 / a0, B1 = high ? -2 * B0 : 2 * B0, A1 = -2 * cw / a0, A2 = (1 - al) / a0
  const y = Float64Array.from(x), n = y.length
  if (!n) return y
  const dc = high ? 0 : 1
  for (let pass = 0; pass < 2; pass++) {
    const at = pass ? n - 1 : 0, d = pass ? -1 : 1
    const u = y[at]
    let z2 = B0 * u - A2 * dc * u, z1 = dc * u - B0 * u
    for (let i = at; i >= 0 && i < n; i += d) {
      const v = y[i], o = B0 * v + z1
      z1 = B1 * v - A1 * o + z2; z2 = B0 * v - A2 * o
      y[i] = o
    }
  }
  return y
}
export const lowpass0 = (x, fc, fs) => biquad0(x, false, fc, fs)
export const highpass0 = (x, fc, fs) => biquad0(x, true, fc, fs)

const variance = (a) => {
  let s = 0, s2 = 0
  for (const v of a) { s += v; s2 += v * v }
  return a.length ? Math.max(0, s2 / a.length - (s / a.length) ** 2) : 0
}

// ── Which tiles breathe ─────────────────────────────────────────────────────
//
//   series  array of n arrays (one per tile), px up with shake removed, at fs
//   okFrac  share of samples each tile was tracked (0-1)
//   cols    tiles per row, for balancing left against right
//   skip    1 for tiles never to use (the room)
//   sway    sideways movement of the person, same length, or null
//   → { w, g, beta: Float32Array n, share, used, agree, sizePx }
//
// Each tile is scored by breathing-band movement against its faster jitter;
// the leading shared pattern of the scored tiles gives w (weight, summing to 1)
// and g (how far that tile moves when the average moves 1 px). The sign is set
// so that the weighted tiles move up: up = inhale. beta is how far a tile rises
// per px of sideways sway, which a plain shirt's sloping shoulder line cannot
// tell from breathing on its own. Left and right get equal say. agree is how
// well the two halves match (correlation, -1 to 1).
export function learnWeights(series, okFrac, fs = GRID_HZ, { band = [0.05, 0.7], cols = 0, skip = null, sway = null } = {}) {
  const n = series.length, T = series[0]?.length ?? 0
  const w = new Float32Array(n), g = new Float32Array(n), beta = new Float32Array(n)
  const none = (used = 0) => ({ w, g, beta, share: NaN, used, agree: NaN, sizePx: NaN })
  if (T < fs * 8) return none()
  const inBand = (x) => lowpass0(highpass0(x, band[0], fs), band[1], fs)
  const c = []
  for (let k = 0; k < n; k++) {
    if (skip?.[k] || (okFrac && okFrac[k] < 0.7)) continue
    const slow = inBand(series[k]), vb = variance(slow), vn = variance(highpass0(series[k], 1.2, fs))
    const score = vb / (vb + 6 * vn + 0.0025)              // 0.05 px floor
    if (vb > 0 && score >= 0.3) c.push({ k, score, slow, sd: Math.sqrt(vb) })
  }
  if (c.length < 2) return none(c.length)
  // sway, if there is enough of it to matter
  const S = sway && variance(sway) > 0.25 ? inBand(sway) : null
  // A sway lifts one side and drops the other, so only the part of beta that
  // differs between tiles is kept. What all tiles share could be breathing.
  const setBeta = (raw) => {
    let a = 0, b = 0
    c.forEach((x, i) => { a += x.score * raw[i]; b += x.score })
    c.forEach((x, i) => { beta[x.k] = Math.max(-1.5, Math.min(1.5, raw[i] - a / b)) })
  }
  if (S) {
    const ss = S.reduce((q, v) => q + v * v, 0)
    setBeta(c.map(x => x.slow.reduce((q, v, t) => q + v * S[t], 0) / ss))
  }
  const typical = mid(c.map(x => x.sd))
  let u = null
  const load = new Float64Array(c.length)
  const passes = S ? 3 : 1
  for (let pass = 0; pass < passes; pass++) {
    // no tile may outweigh the rest just by moving a lot (someone walking past)
    const Z = c.map(x => {
      const b = beta[x.k], f = x.score / Math.max(1, x.sd / (2.5 * typical)) ** 2
      return x.slow.map((v, t) => (v - (S ? b * S[t] : 0)) * f)
    })
    u = new Float64Array(T)
    for (const z of Z) for (let t = 0; t < T; t++) u[t] += z[t]
    if (variance(u) < 1e-9) u = Float64Array.from(Z[0])
    let before = 0
    for (let it = 0; it < 25; it++) {
      let nu = 0
      for (let t = 0; t < T; t++) nu += u[t] * u[t]
      nu = Math.sqrt(nu) || 1
      if (it > 2 && Math.abs(nu - before) < 1e-4 * nu) break
      before = nu
      const nextU = new Float64Array(T)
      for (let i = 0; i < Z.length; i++) {
        let d = 0
        const z = Z[i]
        for (let t = 0; t < T; t++) d += z[t] * u[t]
        load[i] = d / nu
        for (let t = 0; t < T; t++) nextU[t] += z[t] * load[i]
      }
      u = nextU
    }
    if (S) {                                               // each tile = gain × breath + beta × sway
      let uu = 0, ss = 0, us = 0
      for (let t = 0; t < T; t++) { uu += u[t] * u[t]; ss += S[t] * S[t]; us += u[t] * S[t] }
      const det = uu * ss - us * us
      if (det < 0.3 * uu * ss) break                       // breath and sway move together: cannot be told apart
      setBeta(c.map(x => {
        let xu = 0, xs = 0
        for (let t = 0; t < T; t++) { xu += x.slow[t] * u[t]; xs += x.slow[t] * S[t] }
        return (xs * uu - xu * us) / det
      }))
    }
  }
  let sum = 0, peak = 0, uu = 0
  for (let t = 0; t < T; t++) uu += u[t] * u[t]
  for (const v of load) { sum += v; peak = Math.max(peak, Math.abs(v)) }
  const sign = sum < 0 ? -1 : 1
  let used = 0, cx = 0, abs = 0, tot = 0, got = 0
  c.forEach((x, i) => {
    let xu = 0
    const clean = x.slow.map((v, t) => v - (S ? beta[x.k] * S[t] : 0))
    for (let t = 0; t < T; t++) { xu += clean[t] * u[t]; tot += clean[t] * clean[t] }
    const gain = xu / (uu || 1)
    got += gain * gain * uu
    x.clean = clean
    if (Math.abs(load[i]) < 0.25 * peak) return
    w[x.k] = Math.abs(load[i]) * x.score; g[x.k] = sign * gain
    used++; abs += w[x.k]; cx += w[x.k] * (cols ? x.k % cols : 0)
  })
  let agree = NaN
  if (cols && used >= 4) {
    cx /= abs
    const sideOf = (k) => { const d = k % cols - cx; return Math.abs(d) < 0.3 ? 0 : Math.sign(d) }
    let L = 0, R = 0
    const tl = new Float64Array(T), tr = new Float64Array(T)
    for (const x of c) {
      if (!w[x.k]) continue
      const s = sideOf(x.k)
      if (!s) continue
      if (s < 0) L += w[x.k]; else R += w[x.k]
      const to = s < 0 ? tl : tr, f = w[x.k] * Math.sign(g[x.k])
      for (let t = 0; t < T; t++) to[t] += f * x.clean[t]
    }
    if (L > 0.1 * abs && R > 0.1 * abs) {
      const half = (L + R) / 2
      for (let k = 0; k < n; k++) if (w[k]) { const s = sideOf(k); if (s) w[k] *= half / (s < 0 ? L : R) }
      agree = correlation(tl, tr)
    }
  }
  // scale: w sums to 1, and g averages 1 over w
  let W = 0, G = 0
  for (let k = 0; k < n; k++) W += w[k]
  for (let k = 0; k < n; k++) { w[k] /= W || 1; G += w[k] * Math.abs(g[k]) }
  for (let k = 0; k < n; k++) g[k] /= G || 1
  // size of the shared movement in average-tile px, trough to peak
  return { w, g, beta, share: tot > 0 ? got / tot : NaN, used, agree, sizePx: 2 * Math.SQRT2 * Math.sqrt(uu / T) * (G || 0) }
}

export function correlation(a, b) {
  const n = Math.min(a.length, b.length)
  let ma = 0, mb = 0, ab = 0, aa = 0, bb = 0
  for (let i = 0; i < n; i++) { ma += a[i] / n; mb += b[i] / n }
  for (let i = 0; i < n; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2 }
  return ab / Math.sqrt(aa * bb || 1)
}

// One trace from many tiles, by adding up changes from sample to sample. A tile
// that loses its patch, or a new set of weights, then never shows up as a step.
// Tiles whose change does not fit the shared movement count for less, so someone
// walking behind does not pull the trace.
//   push({ values (up), ok, sway }, model) → { v, held }
//   held = share of the weight that was tracked
export function createCombiner(border = [], unit = 1) {
  const room = createShake(border, unit)
  let prev = null, was = null, prevShake = 0, prevSway = NaN, v = 0
  const resid = []
  return {
    push({ values, ok, sway = NaN }, { w, g, beta }) {
      const shake = room.push(values, ok)
      let held = 0
      if (prev) {
        const dSh = shake - prevShake
        const dSw = Number.isFinite(sway) && Number.isFinite(prevSway) ? sway - prevSway : 0
        const change = (k) => values[k] - prev[k] - dSh - beta[k] * dSw
        const fit = (scale, about) => {
          let a = 0, b = 0
          for (let k = 0; k < w.length; k++) {
            if (!w[k] || !ok[k] || !was[k]) continue
            const d = change(k), h = scale ? Math.min(1, scale / (Math.abs(d - g[k] * about) + 1e-9)) : 1
            a += h * w[k] * g[k] * d; b += h * w[k] * g[k] * g[k]
          }
          return b > 0 ? a / b : 0
        }
        for (let k = 0; k < w.length; k++) if (w[k] && ok[k] && was[k]) held += w[k]
        if (held > 0.15) {
          let step = fit(0, 0)
          for (let it = 0; it < 3; it++) {
            resid.length = 0
            for (let k = 0; k < w.length; k++) if (w[k] && ok[k] && was[k]) resid.push(Math.abs(change(k) - g[k] * step))
            step = fit(1.5 * mid(resid) + 0.02 / unit, step)
          }
          v += step * unit
        }
      }
      prev = Float32Array.from(values); was = Uint8Array.from(ok); prevShake = shake; prevSway = sway
      return { v, held }
    },
  }
}

// Movement worth following: enough tiles, both sides of the body agreeing, and
// more than sub-pixel noise. An empty chair fails this.
export const MIN_BREATH_PX = 0.3
export function looksLikeBreathing(m) {
  if (m.used < 4 || !(m.sizePx >= MIN_BREATH_PX)) return false
  return Number.isFinite(m.agree) ? m.agree > 0.5 : m.used >= 6 && m.share > 0.6
}

// Weights from stored grid samples (1/100 px, uncorrected).
export function learnFromGrid({ up, ok, sway }, cols, rows, fs = GRID_HZ) {
  const n = cols * rows, len = up.length, border = borderTiles(cols, rows), skip = new Uint8Array(n)
  for (const k of border) skip[k] = 1
  const S = Array.from({ length: n }, () => new Float64Array(len)), okf = new Float32Array(n)
  const room = createShake(border, 0.01)
  for (let i = 0; i < len; i++) {
    const sh = room.push(up[i], ok[i])
    for (let k = 0; k < n; k++) { S[k][i] = (up[i][k] - sh) / 100; okf[k] += ok[i][k] / len }
  }
  // sway is known only while a face or patterned cloth is tracked
  const known = sway ? sway.filter(v => v != null).length : 0
  let last = 0
  const sw = known > 0.9 * len ? Float64Array.from(sway, v => (last = v ?? last) / 100) : null
  return learnWeights(S, okf, fs, { cols, skip, sway: sw })
}

// ── Live processor ──────────────────────────────────────────────────────────
//
//   const p = createCameraProcessor({ w, h })
//   p.pushFrame(tMs, gray) → { t, v, held } for this frame (px, + = inhale)
//   p.history(windowMs) → { t, v }     live trace, recent mean removed
//   p.stats() → { fps, sizePx, share, used, agree, held }
//   p.weights.w, p.tracker.usable      for drawing the breath map
//   p.grid                             everything stored: { t, up: [Int16Array], ok, sway }
//
// The stored grid keeps every tile at ~10 Hz in 1/100 px, before any correction.
// record: keep all of it (a guided test). Otherwise only what learning needs, so
// the live view can stay open for hours.
export function createCameraProcessor({ w, h, gridHz = GRID_HZ, learnS = 25, keepMs = 65000, record = false } = {}) {
  const tracker = createTileTracker({ w, h })
  const n = tracker.n, border = borderTiles(tracker.cols, tracker.rows)
  const T = [], U = [], O = [], X = []
  const isBorder = new Uint8Array(n)
  for (const k of border) isBorder[k] = 1
  const live = { t: [], v: [] }
  const mix = createCombiner(border), sideStep = createSway(isBorder)
  let nextGrid = -Infinity, lastLearn = -Infinity, frames = [], held = 0
  let acc = new Float64Array(n), accN = 0, accOk = new Uint16Array(n)
  let weights = { w: new Float32Array(n), g: new Float32Array(n), beta: new Float32Array(n), share: NaN, used: 0, agree: NaN }

  function learn() {
    const from = Math.max(0, T.length - Math.round(learnS * gridHz))
    const next = learnFromGrid({ up: U.slice(from), ok: O.slice(from), sway: X.slice(from) }, tracker.cols, tracker.rows, gridHz)
    if (looksLikeBreathing(next)) weights = next
  }

  return {
    tracker, border,
    get grid() { return { t: T, up: U, ok: O, sway: X, cols: tracker.cols, rows: tracker.rows } },
    get weights() { return weights },
    pushFrame(t, gray) {
      if (frames.length && t <= frames[frames.length - 1]) return null
      const r = tracker.push(gray)
      frames.push(t)
      while (frames.length && t - frames[0] > 3000) frames.shift()
      const sway = sideStep.push(r)
      const m = mix.push({ values: r.up, ok: r.ok, sway }, weights)
      held += 0.2 * ((weights.used ? m.held : 0) - held)
      if (weights.used) {
        live.t.push(t); live.v.push(m.v)
        if (live.t.length > 64 && t - live.t[0] > keepMs * 1.2) {
          const cut = live.t.findIndex(x => t - x <= keepMs)
          live.t.splice(0, cut); live.v.splice(0, cut)
        }
      }
      for (let k = 0; k < n; k++) { acc[k] += r.up[k]; accOk[k] += r.ok[k] }
      accN++
      if (t >= nextGrid) {
        const row = new Int16Array(n), okRow = new Uint8Array(n)     // average since the last grid sample
        for (let k = 0; k < n; k++) {
          row[k] = Math.max(-32767, Math.min(32767, Math.round(acc[k] / accN * 100)))
          okRow[k] = accOk[k] === accN ? 1 : 0
        }
        T.push(t); U.push(row); O.push(okRow); X.push(Number.isFinite(sway) ? Math.round(sway * 100) : null)
        acc = new Float64Array(n); accOk = new Uint16Array(n); accN = 0
        // from the schedule, not from this frame, so 15 or 24 frames a second still average 10 Hz
        nextGrid = t - nextGrid < 1000 / gridHz ? nextGrid + 1000 / gridHz : t + 1000 / gridHz
        if (!record && T.length > 2 * learnS * gridHz) {
          const cut = T.length - learnS * gridHz
          for (const a of [T, U, O, X]) a.splice(0, cut)
        }
        if (t - lastLearn > (weights.used ? 2000 : 1000) && T.length >= gridHz * 8) { lastLearn = t; learn() }
      }
      return { t, v: m.v, held: weights.used ? m.held : 0, ready: weights.used > 0 }
    },
    history(windowMs = 30000) {
      const end = live.t[live.t.length - 1]
      let i = live.t.length
      while (i > 0 && end - live.t[i - 1] <= windowMs) i--
      const t = live.t.slice(i), v = live.v.slice(i)
      const m = v.reduce((a, b) => a + b, 0) / (v.length || 1)
      return { t, v: v.map(x => x - m) }
    },
    stats() {
      const span = frames.length > 1 ? (frames[frames.length - 1] - frames[0]) / 1000 : 0
      const s = Float64Array.from(this.history(15000).v).sort()
      const q = (p) => s[Math.floor((s.length - 1) * p)]
      return {
        fps: span > 0 ? (frames.length - 1) / span : NaN,
        sizePx: s.length > 40 ? q(0.95) - q(0.05) : NaN,
        share: weights.share, used: weights.used, agree: weights.agree, held,
      }
    },
  }
}

// ── A simulated person (for ?sim=1 and the tests) ───────────────────────────
//
// frame({ up, side, shakeX, shakeY, gain, empty, visitor }) → grey frame: torso
// raised and swayed (px) over a still room, camera shake, exposure gain, someone
// walking behind (visitor 0-1 across), sensor noise. plain: a shirt with almost
// no pattern. blankWall: an evenly shaded wall. smoothNoise: noise smeared over
// neighbouring pixels, as phone cameras leave it.
export function createSimPerson({ w, h, seed = 3, noise = 1.5, plain = false, blankWall = false, smoothNoise = false } = {}) {
  let a = seed >>> 0
  const rand = () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  // smooth random texture: a coarse random grid, linearly interpolated
  const texture = (cell, lo, hi) => {
    const cw = Math.ceil(w / cell) + 2, ch = Math.ceil(h / cell) + 2
    const g = Float32Array.from({ length: cw * ch }, () => lo + (hi - lo) * rand())
    const out = new Float32Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const gx = x / cell, gy = y / cell, i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j
      out[y * w + x] = (g[j * cw + i] * (1 - u) + g[j * cw + i + 1] * u) * (1 - v)
        + (g[(j + 1) * cw + i] * (1 - u) + g[(j + 1) * cw + i + 1] * u) * v
    }
    return out
  }
  const bg = blankWall ? Float32Array.from({ length: w * h }, (_, i) => 200 - 40 * (i % w) / w - 20 * Math.floor(i / w) / h) : texture(Math.max(8, Math.round(w / 14)), 145, 205)
  const shirt = plain ? texture(Math.round(w / 5), 78, 92) : texture(Math.max(5, Math.round(w / 45)), 55, 115)
  const mask = new Float32Array(w * h)
  const cx = w / 2, headY = h * 0.27, headR = w * 0.15, shY = h * 0.46
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = Math.abs(x - cx)
    const top = shY + 0.35 * dx * dx / (w * 0.45)              // sloping shoulders
    const torso = dx < w * 0.42 ? Math.max(0, Math.min(1, (y - top) / 2 + 0.5)) : 0
    const r = Math.hypot(x - cx, (y - headY) * 0.8)
    const head = Math.max(0, Math.min(1, (headR - r) / 2 + 0.5))
    const neck = dx < w * 0.07 && y > headY && y < shY + 10 ? 1 : 0
    mask[y * w + x] = Math.max(torso, head, neck)
    if (Math.max(head, neck) > torso) shirt[y * w + x] = 165 + 12 * Math.sin(x / 9) * Math.cos(y / 7)
  }
  const N = 65536
  const noiseTab = Float32Array.from({ length: N }, () => noise * Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(2 * Math.PI * rand()))
  if (smoothNoise) {                                        // blur along both directions, then restore the size
    const a = Float32Array.from(noiseTab), at = (i) => a[(i + 2 * N) % N]
    for (let i = 0; i < N; i++) noiseTab[i] = (at(i - 1) + at(i) + at(i + 1) + at(i - w) + at(i) + at(i + w) + at(i - w - 1) + at(i + w + 1) + at(i + 1 - w) + at(i - 1 + w)) / 3.46
  }
  const out = new Float32Array(w * h)
  const clampY = (y) => Math.max(0, Math.min(h - 1, y)), clampX = (x) => Math.max(0, Math.min(w - 1, x))
  return {
    frame({ up = 0, side = 0, shakeX = 0, shakeY = 0, gain = 1, empty = false, visitor = null } = {}) {
      let p = Math.floor(rand() * N)
      // where each output pixel comes from, in the room and in the person layer
      const by = Math.floor(shakeY), bfy = shakeY - by, bx = Math.floor(shakeX), bfx = shakeX - bx
      const py = up + shakeY, px = shakeX - side
      const iy = Math.floor(py), fy = py - iy, ix = Math.floor(px), fx = px - ix
      const vx = visitor == null ? -1e9 : visitor * w
      for (let y = 0; y < h; y++) {
        const b1 = clampY(y + by) * w, b2 = clampY(y + by + 1) * w
        const p1 = clampY(y + iy) * w, p2 = clampY(y + iy + 1) * w
        for (let x = 0; x < w; x++) {
          const x1 = clampX(x + bx), x2 = clampX(x + bx + 1)
          let v = (bg[b1 + x1] * (1 - bfx) + bg[b1 + x2] * bfx) * (1 - bfy) + (bg[b2 + x1] * (1 - bfx) + bg[b2 + x2] * bfx) * bfy
          if (Math.abs(x - vx) < w * 0.12 && y > h * 0.12) v = 70 + 20 * Math.sin((x - vx) / 5) * Math.cos(y / 8)
          if (!empty) {
            const u1 = clampX(x + ix), u2 = clampX(x + ix + 1)
            const m = (mask[p1 + u1] * (1 - fx) + mask[p1 + u2] * fx) * (1 - fy) + (mask[p2 + u1] * (1 - fx) + mask[p2 + u2] * fx) * fy
            if (m > 0) {
              const s = (shirt[p1 + u1] * (1 - fx) + shirt[p1 + u2] * fx) * (1 - fy) + (shirt[p2 + u1] * (1 - fx) + shirt[p2 + u2] * fx) * fy
              v = v * (1 - m) + m * s
            }
          }
          p = (p + 1) & (N - 1)
          out[y * w + x] = Math.max(0, Math.min(255, Math.round(v * gain + noiseTab[p])))
        }
      }
      return out
    },
  }
}
