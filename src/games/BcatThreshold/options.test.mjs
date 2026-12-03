// Headless checks: the arm comes from the assignment slot in a study and only a preview reads the URL.
// Also the participant texts' shape.
// Run: node --test src/games/BcatThreshold/options.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARM_SLOT, armFromAssignments, previewOptions, initialChoice } from './options.js'
import { instructionPages, richParts, pacerReminder, releaseKeysCue, PRACTICE_FEEDBACK } from './texts.js'
import { makeConfig } from './config.js'
import { STEP_SETTINGS } from './stepSettings.js'

test('a study run takes the arm from bcat_arm and fails closed without a valid one', () => {
  assert.equal(ARM_SLOT, 'bcat_arm')
  for (const arm of ['vision', 'touch', 'breath', 'vision_hold']) assert.equal(armFromAssignments({ bcat_arm: arm }), arm)
  for (const bad of [null, undefined, {}, { bcat_arm: '' }, { bcat_arm: 'Touch' }, { bcat_arm: 'smell' }, { arm: 'touch' }, 'touch']) {
    assert.equal(armFromAssignments(bad), null, JSON.stringify(bad))
  }
  assert.deepStrictEqual(initialChoice({ studyMode: true, assignments: { bcat_arm: 'breath' } }), { arm: 'breath', demo: false, simulate: false, practice: true, limitS: null, sim: null })
  assert.deepStrictEqual(initialChoice({ studyMode: true, assignments: null }), { error: 'no_arm' })
})

test('a study run ignores the URL entirely, even inside a preview client', () => {
  const c = initialChoice({ studyMode: true, preview: true, assignments: { bcat_arm: 'vision' }, search: '?arm=touch&demo=1&simulate=1&practice=0', quickDemo: true })
  assert.deepStrictEqual(c, { arm: 'vision', demo: false, simulate: false, practice: true, limitS: null, sim: null })
  assert.deepStrictEqual(initialChoice({ studyMode: true, assignments: {}, search: '?arm=touch' }), { error: 'no_arm' })
})

test('a preview reads arm, demo, simulate and practice from the URL, or offers the chooser', () => {
  assert.deepStrictEqual(previewOptions('?arm=touch&demo=1'), { arm: 'touch', demo: true, simulate: false, practice: true, limitS: null, sim: null })
  assert.deepStrictEqual(previewOptions('?arm=breath&simulate=1&practice=0'), { arm: 'breath', demo: false, simulate: true, practice: false, limitS: null, sim: null })
  assert.deepStrictEqual(previewOptions('', { quickDemo: true }).demo, true, 'a short-version share link is the demo')
  assert.equal(previewOptions('?arm=TOUCH').arm, null)
  assert.deepStrictEqual(initialChoice({ preview: true, search: '?demo=1' }), { arm: null, demo: true, simulate: false, practice: true, limitS: null, sim: null, chooser: true })
  assert.deepStrictEqual(initialChoice({ preview: false, studyMode: false, search: '?arm=touch' }), { error: 'no_arm' }, 'neither study nor preview')
})

test('a preview may shorten the time limit and name a simulated participant; a study run never', () => {
  const o = previewOptions('?arm=touch&simulate=1&sim=fail_practice&limit_s=90')
  assert.equal(o.limitS, 90)
  assert.equal(o.sim, 'fail_practice')
  assert.equal(previewOptions('?limit_s=0').limitS, null)
  assert.equal(previewOptions('?limit_s=abc').limitS, null)
  assert.equal(previewOptions('?sim=cheat').sim, null)
  const c = initialChoice({ studyMode: true, preview: true, assignments: { bcat_arm: 'touch' }, search: '?limit_s=5&sim=timeout' })
  assert.equal(c.limitS, null)
  assert.equal(c.sim, null)
})

test('instruction texts: three pages per arm, key caps parsed, the test build wording', () => {
  const keys = makeConfig().keys
  for (const arm of ['vision', 'touch', 'breath', 'vision_hold']) {
    const pages = instructionPages(arm, 5, keys)
    assert.equal(pages.length, 3)
    assert.equal(pages[0].heading, 'Welcome to the Sensory Attention Task')
    assert.match(pages[0].paragraphs[0], /grow and shrink 5 times in a row/)
    assert.match(pages[2].paragraphs[0], /slowed down \(\[\[left arrow\]\]\), stayed the same \(\[\[up arrow\]\]\), or sped up \(\[\[right arrow\]\]\)/)
    for (const p of pages.flatMap(x => x.paragraphs)) assert.doesNotMatch(p, /NORM|<|&[a-z]+;/, 'no markers or HTML left')
  }
  assert.match(instructionPages('touch', 5, keys)[1].paragraphs[0], /hold down the \[\[W\]\] key while the circle expands, and hold down the \[\[S\]\] key while the circle shrinks/)
  assert.match(instructionPages('breath', 5, keys)[1].paragraphs[1], /^As you breathe in, hold down the \[\[W\]\] key\. As you breathe out, hold down the \[\[S\]\] key\. Use your left hand\.$/)
  assert.match(instructionPages('vision', 5, keys)[1].paragraphs[3], /Do not press any keys while the circle is pulsing/)
  // Stage E: watch and hold. The breath page with "breathe normally", the keys following the circle, and the vision
  // page's sentences on what is judged; nothing about tapping or breathing along.
  const vh = instructionPages('vision_hold', 5, keys)[1].paragraphs
  assert.deepStrictEqual(vh, [
    'In the task, you will see a circle that “pulses”: it will grow and shrink 5 times in a row. As the circle pulses, please breathe normally.',
    'As the circle expands, hold down the [[W]] key. As the circle shrinks, hold down the [[S]] key. Use your left hand.',
    'We would like you to watch the circle and judge whether it changes speed as it pulses. You should be judging only over those 5 pulses, not what happened on previous rounds.',
    'The circle could: (i) speed up, (ii) slow down, or (iii) stay the same speed.',
  ])
  assert.deepStrictEqual(vh.slice(2), instructionPages('vision', 5, keys)[1].paragraphs.slice(1, 3), 'what is judged: the vision page, word for word')
  for (const p of vh) assert.doesNotMatch(p, /tap|breathe along|breathe in|breathe out|Do not press/)
  assert.throws(() => instructionPages('smell', 5, keys), /unknown arm/)
  assert.deepStrictEqual(richParts('Hold [[W]] now'), ['Hold ', { key: 'W' }, ' now'])
  assert.deepStrictEqual(richParts('[[W]]'), [{ key: 'W' }])
  assert.equal(pacerReminder('vision', keys), 'Just watch the circle.')
  assert.match(pacerReminder('touch', keys), /while the circle grows/)
  assert.match(releaseKeysCue(keys), /\[\[W\]\] and \[\[S\]\]/)
  assert.deepStrictEqual(Object.keys(PRACTICE_FEEDBACK).sort(), ['no_change', 'slowing', 'speeding'])
})

// Norm, 2026-12-02: the pool study says "expand" and "shrink" for the circle throughout. The pool setting's platform
// selects it; the plain step (no setting) and every other setting keep "grow and shrink", in every arm.
test('the circle\'s words: "expand and shrink" in the pool study (both arms), the plain step unchanged in every arm', () => {
  const keys = makeConfig().keys
  const pool = STEP_SETTINGS.bcat_threshold_ab_pool
  assert.equal(pool.platform, 'pool')
  const all = pages => pages.flatMap(x => x.paragraphs).join(' ')
  for (const arm of pool.arms) {
    const pages = instructionPages(arm, 4, keys, pool.platform)
    assert.equal(pages[0].paragraphs[0], 'In this task you will see a circle expand and shrink 4 times in a row. You will be judging whether things are speeding up, slowing down, or staying the same.')
    assert.ok(pages[1].paragraphs[0].startsWith('In the task, you will see a circle that “pulses”: it will expand and shrink 4 times in a row.'), arm)
    assert.match(all(pages), /expand and shrink/)
    assert.doesNotMatch(all(pages), /grow/i, `${arm}: no "grow" on the pool pages`)
    assert.doesNotMatch(pacerReminder(arm, keys), /grow/i, `${arm}: no "grow" in the cue`)
    // only those two sentences differ from the plain pages
    const plain = instructionPages(arm, 4, keys)
    assert.deepStrictEqual(JSON.parse(JSON.stringify(pages).replaceAll('expand and shrink', 'grow and shrink')), plain)
  }
  assert.equal(pacerReminder('vision_hold', keys), 'Hold [[W]] as the circle expands, [[S]] as the circle shrinks')
  assert.equal(pacerReminder('breath', keys), 'Hold [[W]] as you breathe in, [[S]] as you breathe out')
  // the plain step: no platform, or 'prolific', exactly as before, for every arm (breath included)
  for (const arm of ['vision', 'touch', 'breath', 'vision_hold']) {
    const plain = instructionPages(arm, 4, keys)
    assert.deepStrictEqual(instructionPages(arm, 4, keys, 'prolific'), plain)
    assert.deepStrictEqual(instructionPages(arm, 4, keys, undefined), plain)
    assert.equal(plain[0].paragraphs[0], 'In this task you will see a circle grow and shrink 4 times in a row. You will be judging whether things are speeding up, slowing down, or staying the same.')
    assert.ok(plain[1].paragraphs[0].startsWith('In the task, you will see a circle that “pulses”: it will grow and shrink 4 times in a row.'), arm)
    assert.doesNotMatch(all(plain), /expand and shrink/)
  }
  assert.equal(pacerReminder('touch', keys), 'Hold [[W]] while the circle grows, [[S]] while the circle shrinks')
  assert.throws(() => instructionPages('breath', 4, keys, 'mturk'), /unknown platform/)
})
