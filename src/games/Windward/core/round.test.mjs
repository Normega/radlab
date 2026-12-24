import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRound, createLoad, replayRound, isPatterned } from './round.js'
import { guideSchedule, guideAt } from './guide.js'

const own = { kind: 'own' }
const plan = (row) => ({ kind: 'plan', row })
const tail = { kind: 'rule', row: 'longTail' }

function fly(round, t, [rest, i, pause, out]) {
  const [a, b] = round.control === 'one' ? ['one', 'one'] : ['in', 'out']
  round.begin(t); round.press(a, t += rest); round.release(a, t += i)
  round.press(b, t += pause); round.release(b, t += out)
  round.advance(t + 400)
  return t + 1000
}

test('six kites make a round, on either control', () => {
  for (const control of ['two', 'one']) {
    const round = createRound({ spec: plan('even'), control })
    let t = 0
    for (let n = 0; n < 6; n++) { assert.equal(round.over, false); t = fly(round, t, [500, 5000, 500, 5000]) }
    assert.deepEqual([round.over, round.view(t).endedBy, round.view(t).used], [true, 'flown', 6])
    const r = round.result()
    assert.equal(r.earned, true)
    assert.deepEqual(r.kites.map((k) => k.success), Array(6).fill(true))
    assert.equal(r.patternedMs, 66000)
  }
})

test('begin counts from the moment the out-breath is let go', () => {
  for (const control of ['two', 'one']) for (const gap of [0, 60, 299, 300, 700]) {
    const [a, b] = control === 'one' ? ['one', 'one'] : ['in', 'out']
    const round = createRound({ spec: own, control })
    let t = 0
    for (let n = 0; n < 6; n++) {
      round.begin(t); round.press(a, t += 500); round.release(a, t += 2000); round.press(b, t += 400)
      assert.equal(round.view(t + 100).beginIs, null)  // breathing out
      round.release(b, t += 2000)
      assert.equal(round.view(t).beginIs, 'begin', `${control} ${gap}`)
      t += gap
    }
    round.advance(t + 1000)
    const r = round.result()
    assert.deepEqual([r.endedBy, r.kites.map((k) => k.rest)], ['flown', Array(6).fill(500)], `${control} ${gap}`)
    assert.ok(!r.log.some((e) => e.type === 'note'))
  }
})

test('begin starts over only in the rest; anywhere else it does nothing and is written down', () => {
  const round = createRound({ spec: plan('even') })
  round.begin(0)
  assert.equal(round.view(400).beginIs, 'over')
  round.begin(1000)
  assert.deepEqual([round.view(1000).used, round.view(1400).parts.rest], [0, 400])
  round.press('in', 1500); round.begin(2000)           // breathing in
  round.release('in', 4500); round.begin(4700)         // the pause
  assert.equal(round.view(4700).beginIs, null)
  round.press('out', 5000); round.release('out', 8000)
  round.advance(9000)
  const r = round.result()
  assert.deepEqual(r.log.filter((e) => e.type === 'note').map((e) => [e.t, e.what]), [[2000, 'ignored'], [4700, 'ignored']])
  assert.deepEqual([r.kites.length, r.kites[0].in, r.kites[0].pause, r.kites[0].out], [1, 3000, 500, 3000])
})

test('W15 is never a live rule, and a round has to exist', () => {
  assert.throws(() => createRound({ spec: own, control: 'oneButton300' }))
  assert.throws(() => createRound({ spec: { kind: 'rule', row: 'own' } }))
  assert.throws(() => createRound({ spec: { kind: 'nothing', row: 'even' } }))
})

test('the result does not depend on how often advance is called', () => {
  const run = (step) => {
    const round = createRound({ spec: plan('square'), control: 'one' })
    const script = [[0, 'begin'], [3010, 'press'], [6000, 'release'], [6210, 'press'], [6290, 'release'], [9000, 'press'],
      [12000, 'release'], [12299, 'press'], [13000, 'release'], [14000, 'begin'], [17000, 'press']]
    let t = 0
    for (const [at, what] of script) {
      while (step && t + step < at) round.advance(t += step)
      if (what === 'begin') round.begin(at); else round[what]('one', at)
    }
    round.advance(40000)
    return round.result()
  }
  assert.deepEqual(run(16.7), run(0))
  assert.deepEqual(run(250), run(0))
  assert.deepEqual(run(0).kites.map((k) => [k.ended, k.out]), [['flown', 4000], ['held', null]])
})

test('a press that reaches the page after the next frame still counts', () => {
  const round = createRound({ spec: own })
  round.begin(0); round.press('in', 500); round.release('in', 3000)
  round.press('out', 3500); round.release('out', 5000)
  round.advance(5310)                                  // the frame saw 310 ms with nothing pressed
  round.press('out', 5290)                             // but there had been a press at 290
  round.release('out', 6500)
  round.advance(7000)
  assert.equal(round.result().kites[0].out, 3000)
})

test('an event too late to change what was decided says how late it was', () => {
  const round = createRound({ spec: own })
  round.begin(0); round.press('in', 500); round.release('in', 3000)
  round.press('out', 3500); round.release('out', 5000)
  round.advance(5400)                                  // the kite ended at 5300
  round.press('out', 5250)
  assert.deepEqual(round.result().log.at(-1), { t: 5300, late: 50, type: 'press', pad: 'out' })
})

test('held keys and idle kites are let go, unscored, at their exact limits', () => {
  const held = createRound({ spec: plan('square') })
  held.begin(0); held.press('in', 3000)
  assert.equal(held.view(7999).cue, null)
  assert.equal(held.view(8000).cue, 'letGo')           // the planned 3 s and 2 s more
  held.advance(20000)
  assert.deepEqual([held.view(20000).state, held.view(20000).cue], ['wait', 'kiteLetGo'])
  held.release('in', 20500)
  const [k] = held.result().kites
  assert.deepEqual([k.ended, k.scored, k.end, k.flags.overHeld], ['held', false, 15000, 1])

  const idle = createRound({ spec: plan('square') })
  idle.begin(0); idle.press('in', 3000); idle.release('in', 6000)
  assert.equal(idle.view(9999).cue, null)
  assert.equal(idle.view(10000).cue, 'breatheOut')     // 4 s: the hold cap comes before plan + 2 s
  idle.advance(30000)
  assert.deepEqual([idle.result().kites[0].ended, idle.result().kites[0].end], ['idle', 16000])

  // letting go for an instant does not start the held-key limit over
  const bounce = createRound({ spec: own })
  bounce.begin(0)
  for (let t = 500; t < 20000; t += 2000) { bounce.press('in', t); bounce.release('in', t + 1900) }
  assert.equal(bounce.result().kites[0].end, 12500)
})

test('180 s of patterned breathing a round; own kites are free', () => {
  const run = (spec) => {
    const load = createLoad()
    const round = createRound({ spec, load })
    let t = 0
    while (!round.over) {                              // 40 s a kite, inside every per-key limit
      round.begin(t); round.press('in', t += 9000); round.release('in', t += 11000)
      round.press('out', t += 9000); round.release('out', t += 11000)
      t += 60000                                       // waiting between kites costs nothing
    }
    return { ...round.result(), load }
  }
  const patterned = run(tail)
  assert.deepEqual([patterned.endedBy, patterned.kites.length, patterned.patternedMs, patterned.load.patternedMs], ['cap', 5, 180000, 180000])
  assert.deepEqual([patterned.kites[4].ended, patterned.kites[4].scored], ['cap', false])
  const free = run(own)
  assert.deepEqual([free.endedBy, free.kites.length, free.load.patternedMs], ['flown', 6, 0])
})

test('12 minutes a load: a round starts only if a full-length one fits', () => {
  assert.equal(createLoad({ patternedMs: 540000 }).blocks(plan('even')), null)
  assert.equal(createLoad({ patternedMs: 540001 }).blocks(plan('even')), 'load')
  assert.equal(createLoad({ patternedMs: 720000 }).blocks(own), null)
  assert.throws(() => createRound({ spec: plan('even'), load: createLoad({ patternedMs: 600000 }) }))
})

test('stop lets the kite go and the round waits; dizzy ends patterned play for the load', () => {
  const load = createLoad()
  const round = createRound({ spec: plan('even'), load })
  round.begin(0); round.press('in', 500)
  round.letGo('stop', 2000); round.release('in', 2500)
  assert.deepEqual([round.over, round.view(3000).state, round.view(3000).marks, round.view(3000).used], [false, 'wait', [], 1])
  round.begin(4000)
  round.end('dizzy', 5000)
  round.begin(6000)
  assert.deepEqual([round.over, round.result().endedBy, round.kiteOpen], [true, 'dizzy', false])
  for (const spec of [plan('even'), tail, { kind: 'heart', row: 'even' }]) assert.equal(load.blocks(spec), 'dizzy')
  assert.equal(load.blocks(own), null)
  assert.throws(() => createRound({ spec: plan('even'), load }))
  assert.equal(isPatterned(own), false)
})

test('dizzy in the sixth kite is still recorded as dizzy', () => {
  const round = createRound({ spec: plan('even') })
  let t = 0
  for (let n = 0; n < 5; n++) t = fly(round, t, [500, 5000, 500, 5000])
  round.begin(t); round.end('dizzy', t + 1000)
  assert.equal(round.result().endedBy, 'dizzy')
})

test('dizzy just after the last kite is recorded, and the six kites are kept', () => {
  const load = createLoad()
  const round = createRound({ spec: plan('even'), load })
  let t = 0
  for (let n = 0; n < 6; n++) t = fly(round, t, [500, 5000, 500, 5000])
  assert.equal(round.view(t).endedBy, 'flown')
  round.end('dizzy', t)
  const r = round.result()
  assert.deepEqual([r.endedBy, r.kites.length, r.earned, load.blocks(plan('even'))], ['dizzy', 6, true, 'dizzy'])
})

test('a smaller size lets the kite go and starts the window fresh, inside the same round', () => {
  const round = createRound({ spec: plan('even') })
  let t = 0
  for (let n = 0; n < 3; n++) t = fly(round, t, [500, 5000, 500, 5000])
  round.begin(t); round.setSize('medium', t + 300)
  assert.deepEqual([round.view(t + 400).marks, round.view(t + 400).size, round.view(t + 400).cannotEarn], [[], 'medium', true])
  t += 1000
  for (let n = 0; n < 2; n++) t = fly(round, t, [500, 4000, 500, 4000])
  const r = round.result()
  assert.deepEqual([round.over, r.earned, r.kites.map((k) => k.ended)], [true, false, ['flown', 'flown', 'flown', 'size', 'flown', 'flown']])
})

test('two quick kites say slower is fine; own kites are not commented on', () => {
  for (const [spec, cue] of [[plan('even'), 'slower'], [tail, 'slower'], [own, null]]) {
    const round = createRound({ spec })
    let t = fly(round, 0, [300, 1500, 300, 1500])
    assert.equal(round.view(t).cue, null)
    t = fly(round, t, [300, 1500, 300, 1500])
    assert.equal(round.view(t).cue, cue)
  }
})

test('a pad with no begin is written down and answered, and is not a kite', () => {
  const round = createRound({ spec: own })
  round.press('in', 100); round.release('in', 2000)
  assert.deepEqual([round.view(2000).cue, round.result().log.length, round.result().kites.length], ['beginFirst', 2, 0])
})

test('a split in the sixth kite is still found', () => {
  const round = createRound({ spec: own, control: 'one' })
  let t = 0
  for (let n = 0; n < 5; n++) t = fly(round, t, [500, 3000, 500, 3000])
  round.begin(t); round.press('one', t += 500); round.release('one', t += 1500)
  round.press('one', t += 150); round.release('one', t += 1500)
  round.advance(t + 400)
  assert.equal(round.over, true)
  round.press('one', t += 500); round.release('one', t += 3000)
  assert.deepEqual([round.result().kites[5].flags, round.result().outside], [{ followed: 1 }, 1])
})

test('the guide: rest, in, pause, out from begin, then it waits for the next begin', () => {
  const s = guideSchedule('even', 'full')
  assert.deepEqual(s.turns.map((x) => [x.part, x.at]), [['rest', 0], ['in', 500], ['pause', 5500], ['out', 6000]])
  assert.equal(s.ms, 11000)
  assert.deepEqual(guideAt(s, 3000), { part: 'in', through: 0.5, left: 2500 })
  assert.equal(guideAt(s, 11000), null)
  assert.equal(guideAt(s, null), null)
  const round = createRound({ spec: plan('even') })
  assert.equal(round.view(5000).bead, null)            // nothing moves before begin
  round.begin(20000)
  assert.equal(round.view(20250).bead.part, 'rest')
  round.press('in', 23000)                             // late: the bead has gone on
  assert.equal(round.view(25500).bead.part, 'pause')
  const heart = createRound({ spec: { kind: 'heart', row: 'even' } })
  heart.begin(0)
  assert.equal(heart.view(1000).bead, null)
})

test('a saved round reads the same later, and can be read under any rule', () => {
  const round = createRound({ spec: plan('even') })
  let t = 0
  for (let n = 0; n < 6; n++) t = fly(round, t, [500, 5000, n < 2 ? 200 : 500, 5000])
  const r = round.result()
  const saved = JSON.parse(JSON.stringify(r))
  const { kites, marks, earned } = replayRound(saved)
  assert.deepEqual({ kites, marks, earned }, { kites: r.kites, marks: r.marks, earned: r.earned })
  const lost = (rule) => replayRound(saved, rule).kites.filter((k) => k.flags.pauseLost).length
  assert.deepEqual(['twoPads', 'oneButtonOrder', 'oneButton300'].map(lost), [0, 0, 2])
})
