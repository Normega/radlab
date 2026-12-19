// Off the clock (public/prototypes/off-the-clock.html): what you see must land on the beat you hear.
// Runs the page's own timing rules (SYNC-START..SYNC-END). The measured check in real Chrome is
// `npm run sync:off-the-clock`; run that after any change to the game. website.md §29b.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const html = readFileSync(new URL('../../public/prototypes/off-the-clock.html', import.meta.url), 'utf8')
const rules = html.match(/\/\*SYNC-START[\s\S]*?SYNC-END\*\//)[0]
const SYNC = new Function(`${rules};return SYNC`)()
const close = (a, b, ms, why) => assert.ok(Math.abs(a - b) * 1000 <= ms, `${why}: ${((a - b) * 1000).toFixed(1)} ms off`)

for (const bpm of [90, 110, 130]) {
  const spb = 60 / bpm, timeOf = b => 5 + b * spb

  test(`${bpm} bpm: the swarm lands exactly on the next beat, on the ground`, () => {
    for (let n = 0; n < 16; n++) {
      const [off, land] = SYNC.hop(n, timeOf)
      close(land, timeOf(n + 1), 1, 'landing')
      assert.ok(off > timeOf(n) && off < land, 'sets off between the beats')
      assert.equal(SYNC.travel(land, off, land), 1)
      assert.equal(SYNC.lift(SYNC.travel(land, off, land)), 0)
      assert.ok(SYNC.lift(SYNC.travel((off + land) / 2, off, land)) > 0.9)
    }
  })

  test(`${bpm} bpm: a press takes effect at once or on a sixteenth, never more than a sixteenth later`, () => {
    const beat = timeOf(8), six = spb / 4
    for (let p = beat - spb / 2; p < beat + spb / 2; p += 0.003) {
      const at = SYNC.impact(p, beat, six)
      assert.ok(at >= p - 1e-9 && at - p <= six + 1e-6)
      if (at - p > 1e-6) close((at - beat) / six, Math.round((at - beat) / six), 1, 'on the grid')
      if (p < beat && p > beat - six + 0.036) close(at, beat, 0.001, 'an early press lands on the beat')
    }
  })

  test(`${bpm} bpm: every scheduled beat is heard when it is seen, whatever the sound delay`, () => {
    for (const delay of [0, 0.02, 0.045, 0.12, 0.25]) for (const offset of [-3, 0, 41.7]) for (let b = 0; b < 8; b++) {
      const ctxTime = SYNC.schedule(timeOf(b), offset, delay)
      close(ctxTime - offset + delay, timeOf(b), 0.001, 'heard')
    }
  })
}

test('poses arrive with the beat and then hold', () => {
  assert.equal(SYNC.groove(1), 1)
  assert.equal(SYNC.groove(0), 0)
  assert.equal(SYNC.groove(0.5), 0)
  assert.ok(SYNC.groove(0.75) < 0.5, 'speeds up into the beat')
})

test('the timing ring closes on the beat and the floor is brightest on it', () => {
  assert.equal(SYNC.ring(1), 0)
  assert.equal(SYNC.pulse(0), 1)
  assert.ok(SYNC.pulse(0.5) === 0)
})

test('a move is heard with its impact, or as soon as the device allows', () => {
  assert.equal(SYNC.heard(9.92, 10, 0.05), 10)
  close(SYNC.heard(10, 10, 0.05), 10.05, 0.001, 'late only by the device delay')
})

test('the game uses the shared rules: no sound or landing timed on its own', () => {
  const code = html.replace(rules, '')
  for (const name of ['hop', 'lift', 'travel', 'groove', 'ring', 'pulse', 'impact', 'heard', 'schedule']) assert.ok(code.includes(`SYNC.${name}(`), `SYNC.${name} is not used`)
  for (const fn of ['moveSound', 'phraseSound', 'hurtSound']) {
    const body = code.slice(code.indexOf(`function ${fn}(`)).split('\nfunction ')[0]
    assert.ok(body.includes('ctxAt('), `${fn} must schedule through ctxAt`)
    assert.ok(!body.includes('currentTime'), `${fn} must not play "now": it would miss the beat`)
  }
})
