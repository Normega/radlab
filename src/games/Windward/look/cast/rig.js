// The shared puppet rig: pure geometry, no drawing. One skeleton, four sets of measurements.
// Units: 200 is the height of the tallest teacher. The ground is y = 0 and up is negative.
// A matrix is [a, b, c, d, e, f], as the canvas takes it.

const RAD = Math.PI / 180

export const ID = [1, 0, 0, 1, 0, 0]
export const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
]
export const tr = (x, y) => [1, 0, 0, 1, x, y]
export const rot = (deg) => { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD); return [c, s, -s, c, 0, 0] }
export const sc = (x, y) => [x, 0, 0, y, 0, 0]
export const apply = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
const chain = (...ms) => ms.reduce(mul)

// The turn that points a bone (drawn hanging down its own y) along the vector v.
const aim = (vx, vy) => Math.atan2(-vx, vy) / RAD

// The neutral pose. Arms are [shoulder, elbow, wrist] in degrees, positive away from the body;
// 90 at the shoulder is straight out, 180 straight up. feet are ankles' x from the middle and
// their lift off the ground.
export const REST = {
  root: [0, 0],           // the pelvis, moved from where it stands
  pelvis: 0, torso: 0, head: 0,
  look: [0, 0],           // the face slid across the head: -1 to 1 each way
  armL: [6, 8, 0], armR: [6, 8, 0],
  footL: [0, 0], footR: [0, 0],   // each foot moved from its place: x, lift
  thigh: 1,               // below 1, the thighs point at the viewer (a seat)
  apron: 0, tail: 0, tuft: 0,     // loose pieces, in degrees
}

// Where every bone sits. dims are one teacher's measurements, pose is REST with changes.
export function solve(dims, pose) {
  const p = { ...REST, ...pose }
  const out = { ground: ID }
  const pelvis = chain(tr(p.root[0], -dims.hip + p.root[1]), rot(p.pelvis))
  out.pelvis = pelvis
  out.torso = chain(pelvis, tr(dims.waist[0], dims.waist[1]), rot(p.torso))
  out.apron = chain(out.torso, tr(dims.apron?.[0] ?? 0, dims.apron?.[1] ?? 0), rot(p.apron - p.torso * 0.6))
  out.tail = chain(out.torso, tr(dims.tail?.[0] ?? 0, dims.tail?.[1] ?? 0), rot(p.tail - p.torso))
  const hs = dims.headScale ?? 1
  out.head = chain(out.torso, tr(dims.neck[0], dims.neck[1]), rot(p.head), sc(hs, hs))
  const reach = dims.look ?? [3, 2.4]
  out.face = chain(out.head, tr(p.look[0] * reach[0], p.look[1] * reach[1]))
  out.tuft = chain(out.head, tr(dims.tuft?.[0] ?? 0, dims.tuft?.[1] ?? 0), rot(p.tuft))

  for (const [side, sign] of [['L', -1], ['R', 1]]) {
    const a = p[`arm${side}`]
    const upper = chain(out.torso, tr(sign * dims.shoulder[0], dims.shoulder[1]), rot(-sign * a[0]))
    const fore = chain(upper, tr(0, dims.upper), rot(-sign * a[1]))
    out[`upper${side}`] = upper
    out[`fore${side}`] = fore
    out[`hand${side}`] = chain(fore, tr(0, dims.fore), rot(-sign * (a[2] ?? 0)))

    // legs: the foot stays where the pose puts it and the knee goes where it must
    const hip = apply(pelvis, [sign * dims.hipX, 0])
    const f = p[`foot${side}`]
    const ankle = [sign * dims.stance + f[0], -dims.ankle + f[1]]
    const t = dims.thigh * p.thigh, s = dims.shin
    let dx = ankle[0] - hip[0], dy = ankle[1] - hip[1]
    let d = Math.hypot(dx, dy) || 0.001
    if (d > t + s) { dx *= (t + s) / d; dy *= (t + s) / d; d = t + s }
    if (d < Math.abs(t - s) + 0.01) d = Math.abs(t - s) + 0.01
    const along = (t * t - s * s + d * d) / (2 * d)
    const off = Math.sqrt(Math.max(0, t * t - along * along))
    // knees bend outward
    const knee = [hip[0] + (dx / d) * along + sign * (dy / d) * off, hip[1] + (dy / d) * along - sign * (dx / d) * off]
    const end = [hip[0] + dx, hip[1] + dy]
    out[`thigh${side}`] = chain(tr(hip[0], hip[1]), rot(aim(knee[0] - hip[0], knee[1] - hip[1])), sc(1, p.thigh))
    out[`shin${side}`] = chain(tr(knee[0], knee[1]), rot(aim(end[0] - knee[0], end[1] - knee[1])))
    out[`foot${side}`] = tr(end[0], end[1])
  }
  return out
}

// The arm that puts a wrist at a point given in the torso's own units. bend 1 sends the elbow
// away from the body, -1 toward it. turn is the hand's own angle. Returns [shoulder, elbow, wrist].
export function reach(dims, side, target, bend = 1, turn = 0) {
  const sign = side === 'L' ? -1 : 1
  const a = dims.upper, b = dims.fore
  const sx = sign * dims.shoulder[0], sy = dims.shoulder[1]
  let vx = target[0] - sx, vy = target[1] - sy
  let d = Math.hypot(vx, vy) || 0.001
  const max = (a + b) * 0.999, min = Math.abs(a - b) + 0.01
  const want = Math.max(min, Math.min(max, d))
  vx *= want / d; vy *= want / d; d = want
  const dirOf = (x, y) => Math.atan2(sign * x, y) / RAD
  const t1 = dirOf(vx, vy) + bend * Math.acos((a * a + d * d - b * b) / (2 * a * d)) / RAD
  const ex = sign * Math.sin(t1 * RAD) * a, ey = Math.cos(t1 * RAD) * a
  let rel = dirOf(vx - ex, vy - ey) - t1
  while (rel > 180) rel -= 360
  while (rel <= -180) rel += 360
  const r1 = Math.round(t1 * 10) / 10
  return [r1, Math.round(rel * 10) / 10, turn]
}

const mix = (a, b, t) => a + (b - a) * t
// Part of the way from one pose to another. Numbers slide; anything else changes at the half.
export function blend(a, b, t) {
  if (t <= 0) return a
  if (t >= 1) return b
  const out = {}
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k] ?? REST[k], y = b[k] ?? REST[k]
    if (typeof x === 'number' && typeof y === 'number') out[k] = mix(x, y, t)
    else if (Array.isArray(x) && Array.isArray(y) && typeof x[0] === 'number' && typeof y[0] === 'number') {
      out[k] = Array.from({ length: Math.max(x.length, y.length) }, (_, i) => mix(x[i] ?? 0, y[i] ?? 0, t))
    } else out[k] = t < 0.5 ? x : y
  }
  return out
}

// A paper puppet does not glide: it is moved, and settles. t runs 0 to 1 in whole steps.
export const settle = (t) => (t >= 1 ? 1 : 1 - (1 - t) * (1 - t))

// The joints of a solved pose in rig units, for scenes (a kite line to a hand) and for tests.
export function joints(dims, pose) {
  const m = solve(dims, pose)
  const at = (bone, pt = [0, 0]) => apply(m[bone], pt)
  return {
    hipC: at('pelvis'), neck: at('head'), headC: at('head', dims.headC ?? [0, -20]),
    shoulderL: at('upperL'), shoulderR: at('upperR'),
    elbowL: at('foreL'), elbowR: at('foreR'),
    wristL: at('handL'), wristR: at('handR'),
    palmL: at('handL', [0, dims.palm ?? 6]), palmR: at('handR', [0, dims.palm ?? 6]),
    ankleL: at('footL'), ankleR: at('footR'),
  }
}
