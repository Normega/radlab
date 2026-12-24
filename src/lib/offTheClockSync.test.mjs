// Off the clock, both versions (public/prototypes/off-the-clock*.html): what you see must land on the beat you hear.
// Runs the page's own timing rules (SYNC-START..SYNC-END). The measured check in real Chrome is
// `npm run sync:off-the-clock`; run that after any change to the game. website.md §29b.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const html = readFileSync(new URL('../../public/prototypes/off-the-clock.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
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

const four = readFileSync(new URL('../../public/prototypes/off-the-clock-four-counts.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const light = readFileSync(new URL('../../public/prototypes/off-the-clock-last-light.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const paint = readFileSync(new URL('../../public/prototypes/off-the-clock-pulse-and-paint.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const IMPACT_SIXTEENTH = `  // When a press takes effect: at once if it is on a sixteenth (or up to 35 ms after), otherwise on the next sixteenth\n  impact:(press,beat,six)=>{const n=Math.floor((press-beat)/six+1e-6),late=press-beat-n*six;return late<=.035?press:beat+(n+1)*six},`
const IMPACT_NOW = `  // When a press takes effect: the moment you touch, so the note plays when you hit it, like an instrument\n  impact:press=>press,`
const VERSIONS = [
  ['off-the-clock', html, ['hop', 'lift', 'travel', 'groove', 'ring', 'pulse', 'impact', 'heard', 'schedule'], ['moveSound', 'phraseSound', 'hurtSound']],
  ['four counts', four, ['lift', 'travel', 'groove', 'ring', 'pulse', 'impact', 'heard', 'schedule'], ['moveSound', 'dropSound', 'hurtSound']],
  // the one sanctioned difference: in Last Light a press takes effect the moment you touch (website.md §29b)
  ['last light', light, ['lift', 'travel', 'groove', 'ring', 'pulse', 'impact', 'heard', 'schedule'], ['moveSound', 'dropSound', 'hurtSound'], [IMPACT_SIXTEENTH, IMPACT_NOW]],
  // Pulse and Paint never waits either: its pulse is judged against the beat and sounds at once
  ['pulse and paint', paint, ['lift', 'travel', 'groove', 'ring', 'pulse', 'schedule'], ['moveSound', 'dropSound', 'hurtSound'], [IMPACT_SIXTEENTH, IMPACT_NOW]],
]
for (const [name, page, used, sounds, swap] of VERSIONS) {
  test(`${name}: uses the shared rules, no sound or landing timed on its own`, () => {
    const own = swap ? rules.replace(...swap) : rules
    assert.ok(!swap || own !== rules, 'the sanctioned difference must still apply')
    assert.ok(page.includes(own), 'every version must share identical timing rules')
    const code = page.replace(own, '')
    for (const rule of used) assert.ok(code.includes(`SYNC.${rule}(`), `SYNC.${rule} is not used`)
    for (const fn of sounds) {
      const body = code.slice(code.indexOf(`function ${fn}(`)).split('\nfunction ')[0]
      assert.ok(body.includes('ctxAt('), `${fn} must schedule through ctxAt`)
      assert.ok(!body.includes('currentTime'), `${fn} must not play "now": it would miss the beat`)
    }
  })
}

test('four counts: every note a player can trigger is in key', () => {
  const song = four.match(/\/\*SONG-START[\s\S]*?SONG-END\*\//)[0]
  const { SONG, CHORD, noteFor } = new Function(`${song};return { SONG, CHORD, noteFor }`)()
  for (let count = 0; count < 32; count++) for (let ring = 0; ring < 4; ring++) for (let slot = 0; slot < 8; slot++) {
    const note = noteFor(ring, count, slot), chord = CHORD[SONG[count >> 3][count % 8].c]
    assert.ok([0, 2, 4, 5, 7, 9, 11].includes(note % 12) || chord.some(c => c % 12 === note % 12), `ring ${ring}, count ${count}, slot ${slot}: ${note}`)
  }
})

test('last light: every note a player can trigger is in key, in every song', () => {
  const song = light.match(/\/\*SONG-START[\s\S]*?SONG-END\*\//)[0]
  const { SONGS, CHORD, SONG, MINOR, noteFor, chordFor } = new Function(`${song};return { SONGS, CHORD, SONG, MINOR, noteFor, chordFor }`)()
  SONGS.forEach((s, k) => {
    const scale = k === 0 ? [0, 2, 4, 5, 7, 9, 11] : MINOR.map(x => (x + (s.key || 0)) % 12)
    for (let count = 0; count < 32; count++) {
      const chord = (k === 0 ? CHORD[SONG[count >> 3][count % 8].c] : chordFor(k, count)).map(c => c % 12)
      for (let ring = 0; ring < 4; ring++) for (let slot = 0; slot < 8; slot++) {
        const note = noteFor(ring, count, slot, k)
        assert.ok(scale.includes(note % 12) || chord.includes(note % 12), `${s.n}, ring ${ring}, count ${count}, slot ${slot}: ${note}`)
      }
    }
  })
})

test('last light: a press takes effect the moment you touch, heard as soon as the device allows', () => {
  const { SYNC } = new Function(`${light.match(/\/\*SYNC-START[\s\S]*?SYNC-END\*\//)[0]};return { SYNC }`)()
  for (const p of [9.95, 10, 10.04, 10.1]) {
    assert.equal(SYNC.impact(p, 10, 0.15), p)
    close(SYNC.heard(p, SYNC.impact(p, 10, 0.15), 0.03), p + 0.03, 0.001, 'only the device delay')
  }
})

const paintSim = () => new Function(`${paint.match(/\/\*SIM-START[\s\S]*?SIM-END\*\//)[0]};return { Sim }`)().Sim

test('pulse and paint: nothing happens until the beat is found', () => {
  const S = new (paintSim())()
  S.begin(false, 4)
  for (const [n, ok] of [[0, true], [1, true], [2, false], [3, true]]) S.pulse(n, ok)
  S.end()
  assert.equal(S.warm, 4, 'an off-beat press starts the run again')
  assert.equal(S.foes.length, 0)
  for (let n = 4; n < 8; n++) S.pulse(n, true)
  S.end()
  assert.equal(S.warm, 0)
  assert.ok(S.foes.length > 0)
})

test('pulse and paint: the order of the pads picks the move, and pads pressed together are not a move', () => {
  const play = pads => {
    const S = new (paintSim())()
    S.begin(false); S.moves = ['rise', 'fall', 'flood', 'hammer']; S.charge = 4
    for (const [b, t] of pads) { S.clock = t; S.paint(b) }
    S.pulse(0, true)
    return Object.keys(S.st.byMove).join()
  }
  assert.equal(play([[1, 0], [2, 0.1], [3, 0.2]]), 'rise')
  assert.equal(play([[3, 0], [2, 0.1], [1, 0.2]]), 'fall')
  assert.equal(play([[2, 0], [2, 0.1], [2, 0.2]]), 'hammer')
  assert.equal(play([[1, 0], [1, 0.1], [3, 0.2]]), 'flood')
  assert.equal(play([[1, 0], [2, 0.01], [3, 0.02]]), '')
})

// Near and Far: loops you make, aimed at an area. Its rules are its own; its timing rules are the shared ones
const nearFar = readFileSync(new URL('../../public/prototypes/off-the-clock-near-and-far.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const loops = () => new Function(`${nearFar.match(/\/\*SIM-START[\s\S]*?SIM-END\*\//)[0]};return { Sim }`)().Sim
const COURAGE = 0, HUMOUR = 1, NEAR = 2
const project = (kind, block) => ({ kind, area: 'near', hp: 9, max: 9, block, learn: 0, charge: -99, landed: 0, held: 0 })
const round = (S, c, key, beats) => { for (let b = 0; b < 4; b += 0.5) S.beat(c * 4 + b); for (const b of beats) S.tap(c * 4 + b, key); S.end(c) }

test('near and far: uses the shared timing rules', () => {
  assert.equal(nearFar.match(/\/\*SYNC-START[\s\S]*?SYNC-END\*\//)[0], paint.match(/\/\*SYNC-START[\s\S]*?SYNC-END\*\//)[0])
})

test('near and far: the same round four times locks a loop, and a blocked beat never locks', () => {
  const S = new (loops())()
  S.begin(false); S.wait = 999
  for (let c = 0; c < 3; c++) round(S, c, COURAGE, [0, 2])
  assert.equal(S.loops.mana, null)
  round(S, 3, COURAGE, [0, 2])
  assert.equal(S.loops.mana.key, COURAGE)
  S.ps.near = project('tower', 2)
  for (let c = 4; c < 10; c++) round(S, c, NEAR, [0, 2])
  assert.equal(S.loops.near, null)
  for (let c = 10; c < 14; c++) round(S, c, NEAR, [0, 1])
  assert.ok(S.loops.near)
})

test('near and far: only the right mana does real damage, and only a loop that hurts gets learned', () => {
  const run = key => {
    const S = new (loops())()
    S.begin(false); S.wait = 999
    S.loops.mana = { mask: 1, key, crew: 3 }; S.loops.near = { mask: 1, key: NEAR, crew: 3 }
    S.ps.near = project('tower', 3)
    for (let c = 0; c < 4; c++) round(S, c, COURAGE, [])
    return S.ps.near
  }
  const right = run(COURAGE), wrong = run(HUMOUR)
  assert.ok(9 - right.hp > 10 * (9 - wrong.hp))
  assert.equal(right.learn, 4)
  assert.equal(wrong.learn, 0)
})
