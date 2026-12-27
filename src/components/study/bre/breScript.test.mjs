import { test } from 'node:test'
import assert from 'node:assert/strict'
import { baselineScript, mainScript, positionFor, DUR } from './breScript.js'
import { clipsFor, clipOrder, CLIP_PLAN, SEQUENCES } from './breClips.js'
import { ALL_ITEMS } from './breItems.js'
import { CLIP_ONSET } from '../../../lib/physioMarkers.js'

const positions = (ops) => ops.filter(o => o.kind === 'rating').flatMap(o => o.items.map(i => positionFor(i, o.where)))
const upsets = (ops) => positions(ops).filter(p => p.startsWith('upset_'))

test('positions are built from where the item is asked', () => {
  assert.equal(positionFor('upset', 'b1_m2'), 'upset_b1_m2')
  assert.equal(positionFor('emo_sad', 'b1'), 'emo_b1_sad')
  assert.equal(positionFor('breath_adherence_pct', 'w'), 'breath_w_adherence_pct')
  assert.equal(positionFor('strat_explore', 'practice'), 'strat_practice_explore')
})

test('16 upset ratings per session, 15 not practice, in the plan order (§6b)', () => {
  const all = [...upsets(baselineScript()), ...upsets(mainScript({ version: 'main', condition: 'sf', sequence: 1 }))]
  assert.deepEqual(all, [
    'upset_practice', 'upset_baseline',
    'upset_n1_clip', 'upset_n1_break', 'upset_n2_clip', 'upset_n2_break',
    'upset_b1_m0', 'upset_b1_m1', 'upset_b1_m2', 'upset_b1_m3',
    'upset_w_clip', 'upset_w_break',
    'upset_b2_m0', 'upset_b2_m1', 'upset_b2_m2', 'upset_b2_m3',
  ])
})

test('every rating position is unique and every item exists', () => {
  for (const version of ['main', 'neutral']) for (const condition of ['sf', 'em']) {
    const ops = [...baselineScript(), ...mainScript({ version, condition, sequence: 3 })]
    const p = positions(ops)
    assert.equal(new Set(p).size, p.length, `${version}/${condition} has a repeated position`)
    for (const o of ops.filter(o => o.kind === 'rating')) for (const i of o.items) assert.ok(ALL_ITEMS[i], i)
  }
})

test('each emotion block ends with five appraisal items, the last three about thinking about the clips', () => {
  for (const version of ['main', 'neutral']) {
    const ops = mainScript({ version, condition: 'em', sequence: 4 })
    for (const blk of ['b1', 'b2']) {
      const r = ops.find(o => o.id === `appr_${blk}`)
      assert.deepEqual(r.items, ['appr_relevance', 'appr_handle', 'appr_rumination', 'appr_stop', 'appr_return'])
    }
  }
  assert.equal(ALL_ITEMS.appr_stop.low, 'Not at all difficult')
  assert.equal(ALL_ITEMS.appr_return.high, 'Constantly')
})

test('timing: 180 s baseline, 120 s practice, 60 s breaks, 3 s between the clips of a pair, 3 × 60 s recovery per block', () => {
  const b = baselineScript().filter(o => o.kind === 'segment')
  assert.deepEqual(b.map(o => o.ms), [180000])
  const all = mainScript({ version: 'main', condition: 'em', sequence: 8 })
  const m = all.filter(o => o.kind === 'segment' && !o.id.startsWith('gap_'))
  assert.deepEqual(m.map(o => o.ms), [DUR.practice, 60000, 60000, 60000, 60000, 60000, 60000, 60000, 60000, 60000])
  assert.ok(m.every(o => o.cue))
  // each emotion block: clip a, a silent 3 s cross with no pulse of its own, clip b
  for (const blk of ['b1', 'b2']) {
    const i = all.findIndex(o => o.id === `clip_${blk}_a`)
    assert.deepEqual(all.slice(i, i + 3).map(o => o.id), [`clip_${blk}_a`, `gap_${blk}`, `clip_${blk}_b`])
    assert.equal(all[i + 1].ms, 3000)
    assert.equal(all[i + 1].cue, false)
    assert.equal(all[i + 1].markerOn, null)
  }
})

test('each of the 8 sequences puts one sad and one anger block in the plan §5 order', () => {
  assert.deepEqual(clipsFor({ version: 'main', sequence: 1 }).b1, { emotion: 'sad', pair: 1, clips: CLIP_PLAN.pairs.sad[1] })
  assert.deepEqual(clipsFor({ version: 'main', sequence: 6 }).b1, { emotion: 'anger', pair: 2, clips: CLIP_PLAN.pairs.anger[2] })
  for (const s of Object.keys(SEQUENCES)) {
    const c = clipsFor({ version: 'main', sequence: s })
    assert.deepEqual([c.b1.emotion, c.b2.emotion].sort(), ['anger', 'sad'])
    const order = clipOrder(c)
    assert.equal(new Set(order).size, 7, `sequence ${s} repeats a clip`)
    for (const id of order) assert.ok(CLIP_ONSET[id], `no marker for ${id}`)
  }
})

test('the neutral version shows seven different neutral clips in the same timeline', () => {
  const c = clipsFor({ version: 'neutral' })
  const order = clipOrder(c)
  assert.equal(new Set(order).size, 7)
  assert.ok(order.every(id => id.startsWith('N') || id.startsWith('P')))
  const main = mainScript({ version: 'main', condition: 'sf', sequence: 2 }).map(o => o.id)
  const neu = mainScript({ version: 'neutral', condition: 'sf' }).map(o => o.id)
  assert.deepEqual(neu, main)
})

test('the task refuses to build on a missing or unknown assignment', () => {
  assert.throws(() => mainScript({ version: 'main', condition: 'sf', sequence: 9 }))
  assert.throws(() => mainScript({ version: 'main', condition: 'sf' }))
  assert.throws(() => mainScript({ version: 'other', condition: 'sf', sequence: 1 }))
  assert.throws(() => mainScript({ version: 'main', condition: 'xx', sequence: 1 }))
})

test("the clip plan is Maya's picks, and the versions share the lead-in and washout", () => {
  assert.equal(CLIP_PLAN.provisional, false)
  assert.deepEqual(CLIP_PLAN.pairs, { sad: { 1: ['S6', 'S4'], 2: ['S5', 'S8'] }, anger: { 1: ['A7', 'A3'], 2: ['A1', 'A4'] } })
  assert.deepEqual(CLIP_PLAN.mainNeutral, { n1: 'N3', n2: 'N5', w: 'N8' })
  const neutral = clipsFor({ version: 'neutral' })
  for (const k of ['n1', 'n2', 'w']) assert.equal(neutral[k], CLIP_PLAN.mainNeutral[k])
  // the neutral version shows seven different neutral clips; across all sequences, main uses all eight emotional clips
  assert.equal(new Set(clipOrder(neutral)).size, 7)
  const emotional = new Set()
  for (const seq of Object.keys(SEQUENCES)) {
    const c = clipsFor({ version: 'main', sequence: seq })
    assert.equal(new Set(clipOrder(c)).size, 7, `sequence ${seq} repeats a clip`)
    for (const id of [...c.b1.clips, ...c.b2.clips]) emotional.add(id)
  }
  assert.deepEqual([...emotional].sort(), ['A1', 'A3', 'A4', 'A7', 'S4', 'S5', 'S6', 'S8'])
})

test('each breath-item heading names the stretch it asks about (Dec 27)', () => {
  const ops = mainScript({ version: 'main', condition: 'em', sequence: 1 })
  const stems = Object.fromEntries(ops.filter(o => o.id.startsWith('breath_')).map(o => [o.where, o.stem]))
  assert.deepEqual(stems, {
    practice: 'During the practice...',
    neutral: 'During the two breaks after the first clips...',
    b1: 'During the 3 minutes after these clips...',
    b2: 'During the 3 minutes after these clips...',
  })
})
