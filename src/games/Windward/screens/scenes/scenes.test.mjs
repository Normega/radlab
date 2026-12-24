import test from 'node:test'
import assert from 'node:assert/strict'
import { derive, nextStep, fact } from '../../career/index.js'
import { layoutFor } from '../../look/scenes/layout.js'
import { POSES } from '../../look/cast/poses.js'
import { reach } from '../shell/dev/states.js'
import { sceneBefore } from '../shell/flow.js'
import * as B from './beats.js'
import { spotFor } from './spots.js'

const SIZES = [[360, 640], [390, 844], [844, 390], [1280, 800]]
const EXTRA_POSES = ['ring', 'sheet', 'point']
const start = Date.UTC(2027, 0, 4)

// where the career is, and the scene it is owed there
const SCENES = [
  ['meeting', (s, step) => B.meeting(s, step)],
  ['guided', (s) => B.opening(s, 'guided')],
  ['guided', (s) => B.opening(s, 'guided', true)],
  ['closing', (s, step) => B.closing(s, step)],
  ['offer2', (s) => B.levelClosing(s, 1)],
  ['offer2', (s) => B.levelClosing(s, 1, true)],
  ['offer2', (s, step) => B.offer(s, step)],
  ['level2', (s) => B.opening(s, 2)],
  ['offerHeart', (s) => B.levelClosing(s, 2)],
  ['nineOffer', () => B.nineOffer()],
  ['nine', (s) => B.opening(s, 'nine')],
  ['picks', () => B.picks()],
  ['level3', (s) => B.opening(s, 3)],
  ['offerHeart', (s) => B.levelClosing(s, 3)],
  ['heart', (s) => B.opening(s, 'heart')],
  ['lastFlight', (s) => B.opening(s, 'lastFlight')],
  ['ending', (s) => B.ending(s)],
  ['after', (s) => B.opening(s, 'after')],
  ['level4', (s) => B.opening(s, 4)],
  ['offer5', (s) => B.levelClosing(s, 4)],
  ['level5', (s) => B.opening(s, 5)],
  ['relayed', (s) => B.relayed(s)],
  ['cap', () => B.cap()],
]
const known = new Map()
const stateAt = (id) => {
  if (!known.has(id)) { const { facts, now } = reach(id, { start, tz: 'UTC' }); known.set(id, derive(facts, { now, tz: 'UTC' })) }
  return known.get(id)
}

for (const [i, [id, make]] of SCENES.entries()) {
  test(`${i + 1} ${id}: every beat can be read, stood and left`, () => {
    const state = stateAt(id)
    const beats = make(state, nextStep(state))
    assert.ok(beats.length)
    const roomy = beats.some((b) => b.things.some((t) => t.spot === 'beside'))
    beats.forEach((b, n) => {
      const words = [...b.lines, ...b.small, b.title, b.note, b.aria, ...b.buttons.map((x) => x.label)].filter(Boolean)
      for (const w of words) assert.doesNotMatch(w, /^\[|[{}]|undefined|NaN|null/, w)
      if (!b.keep) assert.ok(b.lines.length || b.small.length || b.title || b.bare)
      if (b.who) assert.ok(b.cast.some((c) => c.who === b.who && !c.far), `${b.who} speaks and is there`)
      for (const c of b.cast) assert.ok([...POSES, ...EXTRA_POSES].includes(c.pose), c.pose)
      const last = n === beats.length - 1
      if (b.buttons.length) assert.equal(!!b.buttons[0].choice, last, 'only the last beat leaves')
      for (const [w, h] of SIZES) {
        const L = layoutFor(b.place, w, h)
        for (const item of [...b.cast, ...b.things]) for (const spot of [item.spot, item.from].filter((x) => x !== undefined)) {
          const at = spotFor({ ...item, spot }, L, { roomy })
          assert.ok(at, `${b.place} has a place for ${item.who ?? item.name} at ${spot}`)
          assert.ok(at.h > 0 && at.x >= 0 && at.x <= w && at.y > 0 && at.y <= h, `${spot} is in the picture at ${w}x${h}`)
        }
      }
    })
  })
}

test('a first round without enough kites leaves the fact out', () => {
  const state = stateAt('meeting')
  const beats = B.meeting(state, { said: null, size: 'medium' })
  assert.equal(beats.length, 3)
  assert.match(beats.at(-1).small[0], /medium/)
})

test('the size says when an even kite is slower than the player breathes', () => {
  const state = stateAt('meeting')
  const said = (whole) => B.meeting(state, { said: { whole, longest: 'out' }, size: 'medium' }).at(-1).small.join()
  assert.match(said(6000), /any size/)
  assert.doesNotMatch(said(9500), /any size/)
})

test('after the sixth round, finishing is the main button', () => {
  const [main, other] = B.cap()[0].buttons
  assert.equal(main.to, 'home')
  assert.equal(other.quiet, true)
})

test('with sound off nobody is told they heard the bells', () => {
  const said = (beats) => beats.flatMap((b) => b.lines).join(' ')
  assert.match(said(B.opening(stateAt('guided'), 'guided')), /hear/)
  assert.doesNotMatch(said(B.opening(stateAt('guided'), 'guided', true)), /hear/)
  assert.doesNotMatch(said(B.levelClosing(stateAt('offer2'), 1, true)), /hear/)
})

test('the closing counts every kite of the day and hangs every one', () => {
  const state = stateAt('closing')
  const [first] = B.closing(state, nextStep(state))
  const inRounds = state.rounds.filter((r) => r.day === state.day.number).flatMap((r) => r.kites).filter((k) => k.ended === 'flown').length
  assert.equal(first.things[0].kites.length, inRounds + 1, 'the last single kite hangs there too')
  assert.match(first.lines[0], new RegExp(`^${inRounds + 1} kites`))
})

test('no offer of an account while there are none', () => {
  const state = stateAt('closing')
  assert.equal(B.closing(state, nextStep(state)).some((b) => b.keep), B.ACCOUNTS_OPEN)
})

// S4: a dizzy press anywhere in the first session ends it. No scene follows that day, and
// the rest is there on another, whole.
const AFTER = { first: 'first', even: 'even', slow: 'slow', guided: 'lastKite', lastKite: 'lastKite' }
const named = (step) => (step.type === 'round' ? { F2: 'first', F4: 'even', F5: 'slow', F6: 'guided' }[step.script] : step.type)
for (const [id, next] of Object.entries(AFTER)) {
  test(`a dizzy press on the card of "${id}" ends the first session for the day`, () => {
    const { facts, now } = reach(id, { start, tz: 'UTC' })
    const all = [...facts, fact.dizzy({ id: 'zz', at: now + 1000, tz: 'UTC' })]
    const at = (ms) => derive(all, { now: now + ms, tz: 'UTC' })
    for (const ms of [2000, 5 * 60000, 11 * 60000, 3 * 3600000]) {
      const step = nextStep(at(ms))
      assert.equal(step.type, 'free')
      assert.equal(step.why, 'dizzy')
      assert.equal(sceneBefore(at(ms), step), null)
    }
    const later = at(24 * 3600000)
    assert.equal(named(nextStep(later)), next)
    for (const b of [...B.closing(later, { account: true }), ...B.meeting(later, { said: null, size: 'medium' })]) for (const w of [...b.lines, ...b.small]) assert.doesNotMatch(w, /undefined|NaN|[{}]/)
  })
}
