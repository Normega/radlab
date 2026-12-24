// node --test src/games/Windward/look/cast/cast.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { PEOPLE, WHO } from './people.js'
import { POSES, poseAt, poseKey } from './poses.js'
import { apply, blend, joints, reach, settle, solve } from './rig.js'

const EXTRA = { bellkeeper: ['ring'], forecaster: ['sheet'] }
const posesOf = (who) => [...POSES, ...(EXTRA[who] ?? [])]
const STEPS = Array.from({ length: 700 }, (_, i) => i)
const each = (fn) => {
  for (const who of WHO) for (const pose of posesOf(who)) for (const empty of [false, true]) fn(who, pose, empty)
}
// both hands are on one thing in these, by design
const TWO_HANDED = new Set(['work', 'hand', 'sheet'])

test('the four teachers share one rig and every pose solves', () => {
  assert.deepEqual(WHO, ['kitemaker', 'bellkeeper', 'forecaster', 'operator'])
  each((who, pose, empty) => {
    const m = solve(PEOPLE[who].dims, poseAt(PEOPLE[who], pose, 0, { idle: false, empty }))
    for (const [bone, v] of Object.entries(m)) assert.ok(v.every(Number.isFinite), `${who} ${pose} ${bone}`)
  })
})

test('a piece count a cheap phone can carry', () => {
  for (const who of WHO) {
    const n = Object.entries(PEOPLE[who].pieces).filter(([id, d]) => (!d.hand || d.hand === 'rest') && id !== 'faceBlink').map(([, d]) => d).reduce((s, d) => s + (d.sides?.length ?? 1), 0)
    assert.ok(n >= 18 && n <= 30, `${who} has ${n} pieces`)
  }
})

test('feet stay on the ground in every pose', () => {
  each((who, pose, empty) => {
    for (const step of [0, 13, 200]) {
      const j = joints(PEOPLE[who].dims, poseAt(PEOPLE[who], pose, step, { empty }))
      for (const a of [j.ankleL, j.ankleR]) assert.ok(Math.abs(a[1] + PEOPLE[who].dims.ankle) < 0.01, `${who} ${pose}`)
    }
  })
})

// No pose may read as praise or as disappointment. These are the shapes such readings are made of.
test('no pose is a verdict on a breath', () => {
  each((who, pose, empty) => {
    const person = PEOPLE[who]
    for (const step of [0, 7, 31, 90, 333]) {
      const p = poseAt(person, pose, step, { empty })
      const j = joints(person.dims, p)
      const at = `${who} ${pose}${empty ? ' (empty)' : ''}`
      const headR = 20 * (person.dims.headScale ?? 1)
      // cheering, a raised fist, a wave: no wrist above the eyes
      for (const w of [j.wristL, j.wristR]) assert.ok(w[1] > j.headC[1] - 3, `${at}: a hand is raised above the eyes`)
      // both arms up
      assert.ok(!(j.wristL[1] < j.shoulderL[1] - 4 && j.wristR[1] < j.shoulderR[1] - 4), `${at}: both hands are above the shoulders`)
      // a hand to the face: dismay, a yawn, a blown kiss
      for (const h of [j.palmL, j.palmR]) assert.ok(Math.hypot(h[0] - j.headC[0], h[1] - j.headC[1]) > headR * 0.8, `${at}: a hand is at the face`)
      // folded arms
      assert.ok(!(j.wristL[0] > j.hipC[0] + 3 && j.wristR[0] < j.hipC[0] - 3), `${at}: the arms are crossed`)
      // clapping, or hands clasped: hands together with nothing held between them
      if (!TWO_HANDED.has(pose)) assert.ok(Math.hypot(j.palmL[0] - j.palmR[0], j.palmL[1] - j.palmR[1]) > 12, `${at}: the hands are together`)
      // hands on hips: an empty hand at the waist with its elbow stuck out
      for (const [side, sign] of [['L', -1], ['R', 1]]) {
        const holding = (p.props ?? []).some((q) => q.bone === `hand${side}`)
        const w = j[`wrist${side}`], e = j[`elbow${side}`], s = j[`shoulder${side}`]
        const akimbo = !holding && !TWO_HANDED.has(pose) && Math.abs(w[1] - j.hipC[1]) < 14 && sign * (e[0] - s[0]) > 10 && sign * (e[0] - w[0]) > 8 && !p.seat
        assert.ok(!akimbo, `${at}: a hand is on a hip`)
      }
      // a hung or thrown-back head
      assert.ok(Math.abs(p.head) <= 10 && Math.abs(p.torso) <= 4, `${at}: the head or body is thrown too far`)
      // no thumbs: only the three plain hands exist
      for (const k of Object.values(p.hands ?? {})) assert.ok(['rest', 'open', 'grip'].includes(k), at)
    }
  })
})

test('no face has a mouth or brows to change', () => {
  for (const who of WHO) {
    const ids = Object.keys(PEOPLE[who].pieces)
    assert.ok(ids.includes('face') && ids.includes('faceBlink'))
    assert.ok(!ids.some((id) => /mouth|brow|smile|frown/i.test(id)), who)
  }
})

// Idle life must not offer a rhythm to breathe to: the slowest regular cycle is well under a second and a half,
// and the bouts of work are of uneven length.
test('nothing moves at the pace of a breath', () => {
  for (const who of WHO) {
    const person = PEOPLE[who]
    const loop = person.loops.work
    assert.ok((loop.frames.length * (loop.hold ?? 2)) / 12 <= 1.4, `${who}: the work cycle is too slow`)
    const span = loop.span ?? 53
    const bouts = new Set()
    for (let n = 0; n < 30; n++) {
      let t = 0
      const rest = poseKey({ ...poseAt(person, 'work', n * span + span - 1), blink: 0, tail: 0, apron: 0, tuft: 0, root: 0 })
      while (t < span && poseKey({ ...poseAt(person, 'work', n * span + t), blink: 0, tail: 0, apron: 0, tuft: 0, root: 0 }) !== rest) t++
      bouts.add(t)
    }
    assert.ok(bouts.size >= 6, `${who}: the bouts of work are too regular (${bouts.size})`)
    // blinks do not come at even intervals
    const blinks = STEPS.filter((s) => poseAt(person, 'wait', s).blink && !poseAt(person, 'wait', s - 1).blink)
    const gaps = new Set(blinks.slice(1).map((s, i) => s - blinks[i]))
    assert.ok(blinks.length >= 8 && gaps.size >= 5, `${who}: blinks are too regular`)
  }
})

test('the same teacher, pose and step always give the same picture; a still one has no idle life', () => {
  each((who, pose, empty) => {
    const person = PEOPLE[who]
    assert.equal(poseKey(poseAt(person, pose, 123, { empty })), poseKey(poseAt(person, pose, 123, { empty })))
    const still = poseAt(person, pose, 5, { idle: false, empty })
    assert.equal(poseKey(still), poseKey(poseAt(person, pose, 400, { idle: false, empty })))
    assert.ok(!still.blink)
  })
})

test('what is handed over, and what empty hands hold', () => {
  const held = (who, o) => poseAt(PEOPLE[who], 'hand', 0, { idle: false, ...o }).props.map((p) => p.id)
  assert.deepEqual(held('kitemaker'), ['spool'])
  assert.deepEqual(held('bellkeeper'), ['bell'])
  assert.deepEqual(held('forecaster'), ['page'])
  assert.deepEqual(held('operator'), ['slips'])
  assert.deepEqual(held('operator', { object: 'book' }), ['book'])
  for (const who of WHO) {
    for (const id of ['spool', 'bell', 'page', 'slips', 'book']) if (PEOPLE[who].gift === id) assert.ok(PEOPLE[who].props[id])
    for (const pose of ['wait', 'fly', 'sky', 'down', 'point', 'speak', 'notice', 'work', 'show']) {
      assert.deepEqual(poseAt(PEOPLE[who], pose, 40, { empty: true }).props, [], `${who} ${pose}`)
    }
  }
  assert.ok(PEOPLE.operator.props.book)
})

test('reach puts the wrist where it is asked', () => {
  for (const who of WHO) {
    const dims = PEOPLE[who].dims
    for (const [side, t] of [['R', [30, -20]], ['L', [-12, -10]], ['R', [40, -50]]]) {
      for (const bend of [1, -1]) {
        const m = solve(dims, { [`arm${side}`]: reach(dims, side, t, bend) })
        const w = apply(m[`hand${side}`], [0, 0]), want = apply(m.torso, t)
        assert.ok(Math.hypot(w[0] - want[0], w[1] - want[1]) < 0.5, `${who} ${side} ${t} ${bend}`)
      }
    }
  }
})

test('a move settles in whole steps and ends on the pose', () => {
  const a = poseAt(PEOPLE.kitemaker, 'wait', 0, { idle: false }), b = poseAt(PEOPLE.kitemaker, 'speak', 0, { idle: false })
  assert.equal(blend(a, b, 1), b)
  assert.equal(blend(a, b, 0), a)
  assert.equal(settle(1), 1)
  const mid = blend(a, b, 0.5)
  assert.ok(mid.armR[0] > Math.min(a.armR[0], b.armR[0]) - 0.01 && mid.armR[0] < Math.max(a.armR[0], b.armR[0]) + 0.01)
})
