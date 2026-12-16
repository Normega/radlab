import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CAPTIONS, PRACTICE_PROMPTS, TRAINING_LIVE, captionAt, trainingAudios } from './breTraining.js'
import { BREAK_CUE } from './breItems.js'
import { DUR } from './breScript.js'

// the recorded words, from TEXTS in the script that rendered them
const py = readFileSync(new URL('../../../../scripts/tts/bre_audio.py', import.meta.url), 'utf8')
const block = py.slice(py.indexOf('TEXTS = {'), py.indexOf('\n}', py.indexOf('TEXTS = {')))
function recorded(key) {
  const from = block.indexOf(`"${key}":`)
  assert.ok(from > 0, `${key} is not in bre_audio.py`)
  const rest = block.slice(from + key.length + 3)
  const next = rest.search(/\n {4}("bre_|#)/)
  return [...(next < 0 ? rest : rest.slice(0, next)).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => m[1]).join('')
}

test('captions, prompts and cues on screen are exactly the recorded words', () => {
  for (const [key, lines] of Object.entries(CAPTIONS)) assert.equal(lines.map(l => l[1]).join(' '), recorded(key))
  for (const p of Object.values(PRACTICE_PROMPTS).flat()) assert.equal(p.text, recorded(p.audio))
  for (const c of ['sf', 'em']) assert.equal(BREAK_CUE[c], recorded(`bre_cue_${c}`))
})

test('captions run in order from 0, and the right one shows at a given second', () => {
  for (const lines of Object.values(CAPTIONS)) {
    assert.equal(lines[0][0], 0)
    for (let i = 1; i < lines.length; i++) assert.ok(lines[i][0] > lines[i - 1][0])
  }
  assert.match(captionAt('bre_train_em', 26), /^Is it better or worse/)
  assert.equal(captionAt('bre_cue_sf', 1), '')
})

test('both conditions get three prompts at the same times, the last with time to finish', () => {
  assert.deepEqual(PRACTICE_PROMPTS.sf.map(p => p.at), PRACTICE_PROMPTS.em.map(p => p.at))
  assert.equal(PRACTICE_PROMPTS.sf.length, 3)
  assert.ok(PRACTICE_PROMPTS.sf.at(-1).at + 15000 < DUR.practice)
})

test('prompt recordings load only when prompts are on', () => {
  assert.equal(trainingAudios('sf', { prompts: false }).length, 2)
  assert.equal(trainingAudios('em', { prompts: true }).length, 5)
  assert.equal(trainingAudios('sf').length, TRAINING_LIVE.prompts ? 5 : 2)
})
