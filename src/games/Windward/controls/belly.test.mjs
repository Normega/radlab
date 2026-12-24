import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRound } from '../core/index.js'
import { bellyAccess, createBelly, learn, openBelly, project, readMotion } from './belly.js'

const tilt = (t, rise = 0.4) => { const x = (1 - Math.cos((2 * Math.PI * t) / 5000)) / 2; return [0.1, 9.7 - x * rise, 0.5 + x * rise * 0.5] }
const lesson = (rise, wrong) => ({
  samples: Array.from({ length: 1100 }, (_, n) => ({ t: n * 16, a: tilt(n * 16, rise) })),
  holds: [0, 5000, 10000].map((t, n) => (wrong && n === 1 ? { from: t + 2500, to: t + 5000 } : { from: t, to: t + 2500 })),
})

test('three held in-breaths teach which way is in, whichever way the phone lies', () => {
  for (const rise of [0.4, -0.4]) {
    const { samples, holds } = lesson(rise)
    const got = learn(samples, holds)
    assert.ok(project(got, tilt(2500, rise)) > 0.9)
    assert.ok(Math.abs(project(got, tilt(0, rise))) < 0.1)
  }
})
test('a lesson that taught nothing says why', () => {
  const { samples, holds } = lesson(0.4)
  assert.equal(learn(samples, holds.slice(0, 2)).why, 'few')
  assert.equal(learn(lesson(0.001).samples, holds).why, 'still')
  assert.equal(learn(samples, lesson(0.4, true).holds).why, 'mixed')
})
test('six slow breaths make six kites with no hand on the phone', () => {
  const round = createBelly(createRound({ spec: { kind: 'own' } }))
  for (let t = 0; t < 45000 && !round.over; t += 16) { round.belly.feel(t, (1 - Math.cos((2 * Math.PI * t) / 5000)) / 2); round.advance(t) }
  const { kites } = round.result()
  assert.equal(kites.length, 6)
  kites.forEach((k) => assert.ok(Math.abs(k.rest + k.in + k.pause + k.out - 5000) < 150))
})
test('a phone that is picked up lets the kite go', () => {
  const round = createBelly(createRound({ spec: { kind: 'own' } }))
  for (let t = 0; t < 9000; t += 16) { round.belly.feel(t, (1 - Math.cos((2 * Math.PI * t) / 5000)) / 2); round.advance(t) }
  round.belly.feel(9010, 20)
  assert.equal(round.result().kites.at(-1).ended, 'moved')
  assert.equal(round.belly.lost, 1)
})

// A stand-in for the browser window. send(e) is what the sensor does.
function phone({ ask, secure = true, motion = true } = {}) {
  const on = new Set()
  class DeviceMotionEvent {}
  if (ask) DeviceMotionEvent.requestPermission = ask
  return { isSecureContext: secure, ...(motion && { DeviceMotionEvent }), addEventListener: (_, f) => on.add(f), removeEventListener: (_, f) => on.delete(f), send: (e) => on.forEach((f) => f(e)), on }
}
const real = { accelerationIncludingGravity: { x: 0, y: 9.8, z: 0 } }
test('a device that cannot do it says so: no sensor, no permission, an insecure page', async () => {
  assert.equal(bellyAccess(phone({ motion: false })), 'none')
  assert.equal(bellyAccess(phone({ secure: false })), 'none')
  assert.equal(bellyAccess(phone({ ask: async () => 'granted' })), 'ask')
  assert.equal(await openBelly(phone({ ask: async () => 'denied' })), 'refused')
  assert.equal(await openBelly(phone({ ask: async () => { throw new Error('no press') } })), 'refused')
  const laptop = phone()                                               // the event comes once, empty
  const wait = openBelly(laptop, 20)
  laptop.send({ accelerationIncludingGravity: { x: null, y: null, z: null } })
  assert.equal(await wait, 'none')
  assert.equal(laptop.on.size, 0)
  const good = phone()
  const yes = openBelly(good, 1000)
  good.send(real)
  assert.equal(await yes, 'ok')
  assert.deepEqual(readMotion(real), [0, 9.8, 0])
})
