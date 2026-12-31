// Draws a flight (flight.js) on a canvas, W x H in CSS px. Over and under are told
// by shape: reeds, rocks and a heron stand in the water; willow, wisteria and lanterns
// hang from the top. The pond is a mirror while the flight's `mirror` is up, and an
// animal comes out on it. The newest ducklings fly behind; the rest swim along below.
// All obstacles narrow towards the tip, and the tip of each is drawn where the duck's belly or head must be.
// What counts is a little smaller than what is drawn (HIT_W and BRUSH in flight.js).
import { BREATH_W, DUCK_X, HALF_W } from './flight.js'

const C = {
  sky: ['#F3BFD3', '#FBE3EA', '#FFEBDD'], sun: '#FFF6EC', far: '#E3B4C8', near: '#CE98B4',
  water: ['#E7BED0', '#B98FB0'], glint: 'rgba(255,255,255,.55)',
  dark: '#3A2840', leaf: '#4A3550', line: '#2B2030', duck: '#FFFFFF', wing: '#F1E9EE', beak: '#E58A2F', chick: '#F9DC7C',
  stone: '#6B5670', moss: '#8A7A9C', bird: '#7C6A8C', bloom: '#8E6BB0', paper: '#F2A65A', lit: '#FFD9A0', fur: '#7A5648', fawn: '#C98F62', pad: '#6F9277', shell: '#5F7560', scale: '#D98E8E',
}
const ease = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c) }
const noise = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }

export function geometry(W, H) {
  const duck = Math.max(56, Math.min(0.17 * W, 96)), water = 0.8 * H
  const low = water - 0.62 * duck, high = 0.15 * H, sit = water - 0.14 * duck
  const flyY = (h) => low + (high - low) * h
  return { duck, water, flyY, y: (h, air) => sit + (flyY(h) - sit) * air, tip: (g) => flyY(g.need) + (g.side > 0 ? 0.24 : -0.4) * duck }
}

export function drawScene(ctx, W, H, f, t, { calm = false } = {}) {
  const G = geometry(W, H), x0 = f.x, s = t / 1000
  const X = (wx) => (wx - x0 + DUCK_X) * W

  // sky, sun, far shore
  const sky = ctx.createLinearGradient(0, 0, 0, G.water)
  C.sky.forEach((c, i) => sky.addColorStop(i / 2, c))
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, G.water + 1)
  const sunY = G.water - 0.1 * H, sunX = 0.72 * W
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 0.5 * W)
  glow.addColorStop(0, 'rgba(255,246,236,.95)'); glow.addColorStop(1, 'rgba(255,246,236,0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, G.water)
  ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 0.07 * W, 0, 7); ctx.fill()
  shore(ctx, W, G.water, x0 * 0.12, 0.07 * H, C.far, 3)
  shore(ctx, W, G.water, x0 * 0.3, 0.04 * H, C.near, 11)

  for (const g of f.gates) {
    const px = X(g.x)
    if (px < -0.3 * W || px > 1.2 * W) continue
    const seen = g.state === 'gone' ? 1 - ease((t - g.at) / 700) : ease((t - g.born) / 700)
    if (seen <= 0) continue
    ctx.globalAlpha = seen
    const bend = g.state === 'missed' ? 0.35 * Math.exp(-(t - g.at) / 1100) * Math.cos((t - g.at) / 260) : 0
    const sway = (calm ? 0 : 0.012 * Math.sin(s * 0.9 + g.id)) + bend
    if (g.side > 0) (STAND[g.kind] ?? reeds)(ctx, px, G.water, G.tip(g), HALF_W * W, sway, g.id)
    else (HANG[g.kind] ?? branch)(ctx, px, G.tip(g), HALF_W * W, sway, g.id, W)
    ctx.globalAlpha = 1
  }

  // the newest ducklings fly behind the duck, each where it was
  const size = 0.4 * G.duck, joining = ease((t - f.joinedAt) / 1600), gap = 0.75 * size / W, near = (0.42 * G.duck + 0.4 * size) / W
  const flying = Math.min(f.cleared, Math.max(1, Math.floor((DUCK_X - near) / gap + 1.4)))
  const asleep = f.phase === 'finding' && f.air < 0.1
  const old = along(f.path, x0 - 0.03 * BREATH_W), rise = old ? f.h - old.h : 0
  const y = G.y(f.h, f.air), bob = f.air < 0.5 && !calm ? Math.sin(s * 1.3) * 1.6 : 0
  const birds = () => {
    for (let i = flying - 1; i >= 0; i--) {
      const back = near + (i + joining - 1) * gap, grown = i === 0 ? joining : 1, home = ease(f.flock * (flying + 1) - i)
      const q = along(f.path, x0 - back) ?? { h: f.h, air: f.air }, air = Math.min(q.air, f.air) * (i === 0 ? joining : 1)
      const cx = X(x0 - back) - (1 - home) * (0.2 + 0.3 * noise(i + 60)) * G.duck, cy = G.y(q.h, air) + 0.1 * G.duck + (1 - home) * (0.1 + 0.3 * noise(i + 70)) * G.duck
      chick(ctx, cx, cy, size * (0.4 + 0.6 * grown), s * 2 + i, air)
    }
    duck(ctx, W * DUCK_X, y + bob, G.duck, { tilt: -Math.max(-0.22, Math.min(0.22, rise * 1.6)) * f.air, air: f.air, flap: calm ? 0.3 : Math.sin(s * 5.2) * (rise > 0.01 ? 1 : 0.45), asleep })
  }
  birds()

  const mirror = ease(f.mirror), deep = H - G.water
  // water: what stands above it, upside down, as clear as the pond is still; slow glints show
  // the way it flies
  const wat = ctx.createLinearGradient(0, G.water, 0, H)
  C.water.forEach((c, i) => wat.addColorStop(i, c))
  ctx.fillStyle = wat; ctx.fillRect(0, G.water, W, H - G.water)
  if (mirror > 0.02) {
    const k = ctx.getTransform().a, up = Math.min(G.water, deep / 0.45)
    ctx.save(); ctx.globalAlpha = 0.62 * mirror; ctx.translate(0, G.water); ctx.scale(1, -1)
    ctx.drawImage(ctx.canvas, 0, (G.water - up) * k, W * k, up * k, 0, -deep, W, deep)
    ctx.restore()
  }
  ctx.strokeStyle = C.glint; ctx.lineCap = 'round'
  for (let i = 0; i < 26; i++) {
    const d = noise(i + 1), y = G.water + 6 + d * (deep - 10), len = (0.03 + 0.08 * d) * W
    const px = (((noise(i + 40) * 1.4 - x0 * (0.6 + 0.8 * d)) % 1.4 + 1.4) % 1.4 - 0.2) * W
    ctx.lineWidth = 1 + 1.6 * d; ctx.globalAlpha = (0.35 + 0.4 * noise(i + 80)) * (1 - 0.75 * mirror)
    ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px + len, y); ctx.stroke()
  }
  ctx.globalAlpha = 1

  // rings on the water when a movement breaks the mirror
  if (!calm && f.mode === 'lost' && f.flock > 0) {
    ctx.lineWidth = 2
    for (let i = 0; i < 4; i++) {
      const u = (1 - f.flock) * (0.6 + 0.4 * noise(i + 5))
      ctx.globalAlpha = 0.8 * (1 - u); ctx.beginPath(); ctx.ellipse(W * (0.12 + 0.2 * i), G.water + (0.25 + 0.4 * noise(i + 3)) * deep, 8 + 70 * u, 3 + 16 * u, 0, 0, 7); ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  if (f.guest) {
    const g = f.guest, there = ease((t - g.born) / 1500) * (g.left ? 1 - ease((t - g.left) / 900) : 1), D = 0.62 * G.duck
    const gx = (g.spot - 0.35 * (x0 - g.x)) * W
    if (there > 0 && gx > -D) {
      ctx.save(); ctx.globalAlpha = there; ctx.lineWidth = 2.5; ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = C.line
      ctx.translate(gx, g.kind === 'fawn' ? G.water - 0.012 * H : G.water + 0.16 * deep + (1 - there) * 0.2 * D); ctx.scale(D / 100, D / 100); ctx.lineWidth = 4
      ANIMAL[g.kind](ctx, calm ? 0 : s)
      ctx.restore()
    }
  }

  // every other duckling swims along below, so that the last one shows as much as the first
  const swim = f.cleared - flying, small = Math.max(14, 0.25 * G.duck), across = Math.max(6, Math.floor(0.9 * W / (1.25 * small)))
  for (let i = 0; i < swim; i++) {
    const row = Math.floor(i / across), col = i % across, home = ease(f.flock * (swim + 1) - i), fresh = i === swim - 1 ? joining : 1
    const px = W * 0.05 + (col + 0.5 + (row % 2) * 0.4) * 1.25 * small, py = G.water + 0.34 * deep + row * 0.72 * small
    const out = 1 - home, a = 6.283 * noise(i + 21)
    chick(ctx, px * fresh - (1 - fresh) * small + out * Math.cos(a) * 0.16 * W, py + out * Math.sin(a) * 0.12 * deep + (calm ? 0 : Math.sin(s * 1.4 + i * 1.7) * 1.2), small, s * 2 + i, 0)
  }

  shadow(ctx, W * DUCK_X, G.water + 0.1 * G.duck, G.duck, (1 - 0.7 * f.air * Math.max(0, Math.min(1, f.h))) * (1 - 0.6 * mirror))
  if (f.air < 0.95) birds()                                       // on the water, in front of it
  if (asleep) {
    ctx.fillStyle = C.dark; ctx.font = `${Math.round(0.24 * G.duck)}px "DM Serif Display", Georgia, serif`
    ctx.fillText('z', W * DUCK_X + 0.55 * G.duck, y - 0.45 * G.duck); ctx.fillText('z', W * DUCK_X + 0.7 * G.duck, y - 0.7 * G.duck)
  }
}

// ── The animals of still water ── each about 100 wide, standing or floating at 0, 0
const fillStroke = (ctx, c) => { ctx.fillStyle = c; ctx.fill(); ctx.stroke() }
const eye = (ctx, x, y) => { ctx.fillStyle = C.line; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill() }
const ANIMAL = {
  otter(ctx, s) {                                                 // on its back, paws on its chest
    ctx.rotate(0.03 * Math.sin(s))
    ctx.beginPath(); ctx.moveTo(38, -2); ctx.quadraticCurveTo(62, -10, 70, 0); ctx.quadraticCurveTo(56, 8, 36, 6); fillStroke(ctx, C.fur)
    ctx.beginPath(); ctx.ellipse(4, 0, 42, 15, 0, 0, 7); fillStroke(ctx, C.fur)
    ctx.beginPath(); ctx.ellipse(4, -5, 26, 8, 0, 0, 7); ctx.fillStyle = C.fawn; ctx.fill()
    ctx.beginPath(); ctx.arc(-42, -10, 17, 0, 7); fillStroke(ctx, C.fur)
    ctx.beginPath(); ctx.ellipse(-46, -13, 9, 7, 0, 0, 7); ctx.fillStyle = C.paper; ctx.globalAlpha *= 0.7; ctx.fill(); ctx.globalAlpha /= 0.7
    eye(ctx, -37, -17); eye(ctx, -51, -18); ctx.beginPath(); ctx.arc(-45, -14, 2.6, 0, 7); ctx.fill()
    for (const x of [-8, 6]) { ctx.beginPath(); ctx.ellipse(x, -13, 5, 7, 0.3, 0, 7); fillStroke(ctx, C.fur) }
  },
  swan(ctx, s) {
    ctx.translate(0, Math.sin(s * 0.8))
    ctx.beginPath(); ctx.moveTo(-30, -4); ctx.quadraticCurveTo(-20, 16, 22, 12); ctx.quadraticCurveTo(50, 6, 54, -20); ctx.quadraticCurveTo(28, -26, 6, -18); ctx.quadraticCurveTo(-14, -16, -30, -4); fillStroke(ctx, C.duck)
    const neck = () => { ctx.beginPath(); ctx.moveTo(-22, 0); ctx.bezierCurveTo(-48, -22, -8, -46, -30, -62); ctx.stroke() }
    ctx.lineWidth = 15; neck(); ctx.lineWidth = 8; ctx.strokeStyle = C.duck; neck(); ctx.lineWidth = 4; ctx.strokeStyle = C.line
    ctx.beginPath(); ctx.ellipse(-34, -64, 11, 8, -0.2, 0, 7); fillStroke(ctx, C.duck)
    ctx.beginPath(); ctx.moveTo(-44, -66); ctx.lineTo(-58, -58); ctx.lineTo(-42, -58); ctx.closePath(); fillStroke(ctx, C.beak); eye(ctx, -36, -66)
  },
  fawn(ctx, s) {
    for (const x of [-22, -12, 16, 26]) { ctx.beginPath(); ctx.moveTo(x, -34); ctx.lineTo(x + 1, 0); ctx.stroke() }
    ctx.beginPath(); ctx.ellipse(2, -42, 34, 16, 0, 0, 7); fillStroke(ctx, C.fawn)
    ctx.beginPath(); ctx.moveTo(-20, -46); ctx.lineTo(-38, -78); ctx.lineTo(-24, -82); ctx.lineTo(-10, -54); ctx.closePath(); fillStroke(ctx, C.fawn)
    const n = 3 * Math.sin(s * 0.7)
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(-30 + d * 13, -96 + n, 10, 5, d * -0.5, 0, 7); fillStroke(ctx, C.fawn) }
    ctx.beginPath(); ctx.ellipse(-34, -84 + n, 15, 10, -0.35, 0, 7); fillStroke(ctx, C.fawn); eye(ctx, -34, -87 + n); eye(ctx, -47, -80 + n)
    ctx.fillStyle = C.duck; for (const [x, y] of [[-8, -48], [4, -51], [15, -47], [0, -42], [22, -41]]) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill() }
  },
  turtle(ctx, s) {
    ctx.beginPath(); ctx.ellipse(4, 12, 58, 9, 0, 0, 7); fillStroke(ctx, C.fur)                          // a log
    ctx.beginPath(); ctx.ellipse(-34 - 2 * Math.sin(s * 0.6), -10, 13, 9, -0.3, 0, 7); fillStroke(ctx, C.pad); eye(ctx, -39 - 2 * Math.sin(s * 0.6), -13)
    for (const x of [-14, 22]) { ctx.beginPath(); ctx.ellipse(x, 4, 8, 5, 0, 0, 7); fillStroke(ctx, C.pad) }
    ctx.beginPath(); ctx.moveTo(-26, 2); ctx.quadraticCurveTo(-20, -36, 6, -36); ctx.quadraticCurveTo(32, -36, 36, 2); ctx.closePath(); fillStroke(ctx, C.shell)
    ctx.beginPath(); ctx.moveTo(-8, -32); ctx.lineTo(-10, 1); ctx.moveTo(18, -33); ctx.lineTo(20, 1); ctx.moveTo(-21, -14); ctx.lineTo(31, -14); ctx.stroke()
  },
  frog(ctx, s) {
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.ellipse(0, 6, 54, 12, 0, 0.25, 6.1); ctx.closePath(); fillStroke(ctx, C.pad)
    const p = 1 + 0.05 * Math.sin(s * 3)
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * 22, -4, 12, 8, d * 0.4, 0, 7); fillStroke(ctx, C.leaf) }
    ctx.beginPath(); ctx.ellipse(0, -13, 24, 17 * p, 0, 0, 7); fillStroke(ctx, C.pad)
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * 12, -30, 7.5, 0, 7); fillStroke(ctx, C.pad); eye(ctx, d * 12, -31) }
    ctx.beginPath(); ctx.moveTo(-13, -14); ctx.quadraticCurveTo(0, -6, 13, -14); ctx.stroke()
  },
  fish(ctx, s) {                                                  // up out of the water and back, with a ring where it goes in
    const u = (s % 3.4) / 1.5, up = u < 1
    ctx.strokeStyle = C.glint; ctx.beginPath(); const w = up ? u : Math.min(1, u - 1); ctx.ellipse(up ? -30 : 30, 6, 10 + 26 * w, 3 + 7 * w, 0, 0, 7); ctx.stroke(); ctx.strokeStyle = C.line
    if (!up && s) return
    ctx.translate(-30 + 60 * u, 4 - 190 * u * (1 - u)); ctx.rotate(-1.1 + 2.2 * u)
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-34, -11); ctx.lineTo(-32, 11); ctx.closePath(); fillStroke(ctx, C.scale)
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 11, 0, 0, 7); fillStroke(ctx, C.scale); eye(ctx, 12, -3)
  },
}

// path is in order of x: the last point at or before wx
function along(path, wx) {
  let a = 0, b = path.length - 1
  if (b < 0 || path[0].x > wx) return null
  while (a < b) { const m = (a + b + 1) >> 1; if (path[m].x <= wx) a = m; else b = m - 1 }
  return path[a]
}

function shore(ctx, W, base, shift, height, color, seed) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, base)
  for (let i = 0; i <= 40; i++) {
    const u = i / 40 + shift
    ctx.lineTo(i / 40 * W, base - height * (0.45 + 0.3 * Math.sin(u * 5 + seed) + 0.25 * Math.sin(u * 13 + 2 * seed)))
  }
  ctx.lineTo(W, base); ctx.fill()
}

function reeds(ctx, x, base, tip, half, sway, id) {
  const tall = base - tip, foot = base + 0.05 * tall
  ctx.strokeStyle = ctx.fillStyle = C.dark; ctx.lineCap = 'round'
  for (let i = -4; i <= 4; i++) {
    const r = noise(id * 17 + i + 9), up = tall * (i === 0 ? 1 : 0.97 - 0.05 * Math.abs(i) - 0.12 * r)
    const px = x + i / 4 * half * 1.1, lean = (i / 4) * 0.05 * tall + sway * tall, top = base - up
    ctx.lineWidth = i % 2 ? 2 : 3
    ctx.beginPath(); ctx.moveTo(px, foot); ctx.quadraticCurveTo(px, base - 0.5 * up, px + lean, top); ctx.stroke()
    if (i % 2 === 0) { ctx.beginPath(); ctx.ellipse(px + lean, top + 13, 3.6, 13, lean / up, 0, 7); ctx.fill() }
  }
}

// a pile of round stones, smallest on top
function rocks(ctx, x, base, tip, half, sway, id) {
  const tall = base - tip, n = Math.max(3, Math.round(tall / 34)), foot = base + 6
  ctx.strokeStyle = C.line; ctx.lineWidth = 2.5
  for (let i = 0; i < n; i++) {
    const u = i / n, h = (foot - tip) / n, y = foot - (i + 0.5) * h
    const w = half * (2.3 - 1.4 * u) + 5, off = (noise(id * 13 + i) - 0.5) * 6 * (1 - u) + sway * tall * u * 0.6
    ctx.fillStyle = noise(id * 7 + i) > 0.6 ? C.moss : C.stone
    ctx.beginPath(); ctx.ellipse(x + off, y, w, h * 0.54, (noise(id + i * 3) - 0.5) * 0.16, 0, 7); ctx.fill(); ctx.stroke()
  }
}

// a heron asleep on its feet, neck up
function heron(ctx, x, base, tip, half, sway) {
  const tall = base - tip, body = Math.min(0.34 * tall, 46), by = base - 0.36 * tall, lean = sway * tall * 0.7
  ctx.strokeStyle = C.line; ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = 3
  for (const d of [-4, 5]) { ctx.beginPath(); ctx.moveTo(x + d, by); ctx.lineTo(x + d - 1, base + 5); ctx.stroke() }
  ctx.fillStyle = C.bird
  ctx.beginPath(); ctx.ellipse(x + 3, by - 0.25 * body, 0.36 * body, 0.62 * body, 0.35, 0, 7); ctx.fill(); ctx.stroke()
  const hx = x + lean, hy = tip + 7
  ctx.lineWidth = 9; ctx.strokeStyle = C.line
  const neck = () => { ctx.beginPath(); ctx.moveTo(x - 2, by - 0.6 * body); ctx.bezierCurveTo(x - 16, by - body, hx + 13, hy + 0.3 * (by - hy), hx, hy); ctx.stroke() }
  neck(); ctx.lineWidth = 5; ctx.strokeStyle = C.bird; neck()
  ctx.lineWidth = 2.5; ctx.strokeStyle = C.line; ctx.fillStyle = C.bird
  ctx.beginPath(); ctx.ellipse(hx - 2, hy, 9, 6.5, 0, 0, 7); ctx.fill(); ctx.stroke()
  ctx.fillStyle = C.beak; ctx.beginPath(); ctx.moveTo(hx - 10, hy - 3); ctx.lineTo(hx - 27, hy + 3); ctx.lineTo(hx - 9, hy + 4); ctx.closePath(); ctx.fill(); ctx.stroke()
}

function bough(ctx, x, W) {
  ctx.strokeStyle = C.dark; ctx.lineCap = 'round'; ctx.lineWidth = 9
  ctx.beginPath(); ctx.moveTo(x - 0.16 * W, -6); ctx.quadraticCurveTo(x, 16, x + 0.2 * W, -4); ctx.stroke()
}

// one long hanging flower, narrowing to its tip
function wisteria(ctx, x, tip, half, sway, id, W) {
  bough(ctx, x, W)
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 6); ctx.quadraticCurveTo(x, 0.5 * tip, x + sway * tip, tip - 6); ctx.stroke()
  const n = Math.max(6, Math.round(tip / 11))
  for (let i = 0; i < n; i++) {
    const u = (i + 1) / n, y = 12 + u * (tip - 18), w = (half * 1.9 + 4) * (1 - 0.8 * u), cx = x + sway * tip * u * u
    for (const k of [-1, 1, 0]) {
      ctx.fillStyle = noise(id * 5 + i * 3 + k) > 0.55 ? C.bloom : C.leaf
      ctx.beginPath(); ctx.ellipse(cx + k * w * 0.7, y - (k ? 4 : 0), Math.max(4, w * 0.55), 6.5, k * 0.5, 0, 7); ctx.fill()
    }
  }
}

// paper lanterns on a cord, smallest at the bottom
function lanterns(ctx, x, tip, half, sway, id, W) {
  bough(ctx, x, W)
  const n = Math.max(2, Math.min(5, Math.round(tip / 62))), top = 14, step = (tip - top) / n
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 6); ctx.lineTo(x + sway * tip, tip - 8); ctx.stroke()
  for (let i = 0; i < n; i++) {
    const u = (i + 1) / n, r = Math.min(half * 1.5 + 5, step * 0.4) * (1.15 - 0.35 * u), y = top + (i + 1) * step - r * 1.15, cx = x + sway * tip * u * u
    ctx.fillStyle = (i + id) % 2 ? C.paper : C.lit; ctx.strokeStyle = C.line; ctx.lineWidth = 2.5
    ctx.beginPath(); ctx.ellipse(cx, y, r, r * 1.15, 0, 0, 7); ctx.fill(); ctx.stroke()
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(cx, y, r * 0.45, r * 1.15, 0, 0, 7); ctx.stroke()
  }
}

function branch(ctx, x, tip, half, sway, id, W) {
  bough(ctx, x, W)
  for (let i = -4; i <= 4; i++) {
    const r = noise(id * 23 + i + 5), end = tip * (i === 0 ? 1 : 0.97 - 0.05 * Math.abs(i) - 0.14 * r)
    const px = x + i / 4 * half * 1.1, lean = sway * end
    ctx.lineWidth = 2; ctx.strokeStyle = C.dark
    ctx.beginPath(); ctx.moveTo(px, 4); ctx.quadraticCurveTo(px, 0.5 * end, px + lean, end - 5); ctx.stroke()
    ctx.fillStyle = C.leaf
    for (let y = 26 + 9 * r, n = 0; y < end - 5; y += 17, n++) {
      const u = y / end, lx = px + lean * u * u
      ctx.beginPath(); ctx.ellipse(lx + (n % 2 ? 4 : -4), y, 2.6, 9, n % 2 ? -0.5 : 0.5, 0, 7); ctx.fill()
    }
    ctx.beginPath(); ctx.ellipse(px + lean, end - 9, 2.8, 9, 0, 0, 7); ctx.fill()
  }
}

const STAND = { reeds, rocks, heron }, HANG = { willow: branch, wisteria, lanterns }

function shadow(ctx, x, y, D, k) {
  ctx.fillStyle = `rgba(58,40,64,${0.22 * k})`
  ctx.beginPath(); ctx.ellipse(x, y, 0.45 * D * (0.7 + 0.3 * k), 0.06 * D, 0, 0, 7); ctx.fill()
}

function duck(ctx, x, y, D, { tilt, air, flap, asleep }) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(D / 100, D / 100)
  ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = C.line
  ctx.fillStyle = C.duck                                          // body and tail
  ctx.beginPath(); ctx.moveTo(-50, -12); ctx.quadraticCurveTo(-30, -14, -14, -14); ctx.quadraticCurveTo(22, -18, 30, -2)
  ctx.quadraticCurveTo(28, 20, -4, 21); ctx.quadraticCurveTo(-34, 20, -50, -12); ctx.closePath(); ctx.fill(); ctx.stroke()
  const hx = asleep ? 22 : 33, hy = asleep ? -14 : -25            // neck and head
  ctx.beginPath(); ctx.moveTo(10, -12); ctx.quadraticCurveTo(20, -16, hx - 10, hy + 2); ctx.arc(hx, hy, 11.5, Math.PI, 0.5 * Math.PI + 0.3); ctx.quadraticCurveTo(hx + 2, -4, 29, 4); ctx.fill(); ctx.stroke()
  ctx.fillStyle = C.beak; ctx.beginPath(); ctx.moveTo(hx + 10, hy - 4); ctx.quadraticCurveTo(hx + 23, hy - 2, hx + 23, hy + 3); ctx.quadraticCurveTo(hx + 15, hy + 5, hx + 10, hy + 4); ctx.closePath(); ctx.fill(); ctx.stroke()
  ctx.beginPath()
  if (asleep) { ctx.moveTo(hx, hy - 1); ctx.quadraticCurveTo(hx + 3, hy + 2, hx + 6, hy - 1); ctx.stroke() } else { ctx.fillStyle = C.line; ctx.arc(hx + 3, hy - 2, 2.2, 0, 7); ctx.fill() }
  const up = -30 * flap * air - 6 * air                           // wing: folded on the water
  ctx.fillStyle = C.wing
  ctx.beginPath(); ctx.moveTo(12, -7); ctx.quadraticCurveTo(-8, -16 + 0.5 * up, -32, -6 + up); ctx.quadraticCurveTo(-16, 9 + 0.35 * up, 12, -7); ctx.closePath(); ctx.fill(); ctx.stroke()
  ctx.restore()
}

function chick(ctx, x, y, D, s, air) {
  ctx.save(); ctx.translate(x, y); ctx.scale(D / 100, D / 100)
  ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.strokeStyle = C.line; ctx.fillStyle = C.chick
  ctx.beginPath(); ctx.ellipse(-6, 6, 36, 24, 0, 0, 7); ctx.fill(); ctx.stroke()
  ctx.beginPath(); ctx.arc(24, -18, 19, 0, 7); ctx.fill(); ctx.stroke()
  ctx.fillStyle = C.beak; ctx.beginPath(); ctx.moveTo(42, -22); ctx.lineTo(58, -15); ctx.lineTo(41, -10); ctx.closePath(); ctx.fill()
  ctx.fillStyle = C.line; ctx.beginPath(); ctx.arc(29, -21, 4, 0, 7); ctx.fill()
  const up = air * 14 * Math.sin(3 * s)
  ctx.beginPath(); ctx.moveTo(4, 2); ctx.quadraticCurveTo(-12, -8 - up, -26, 2 - up); ctx.stroke()
  ctx.restore()
}
