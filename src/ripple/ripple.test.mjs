import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EMOTIONS, LABEL_TO_ID, getCompositeLabel } from '../games/StillWater/constants.js'
import { SUGGESTION_FOR, suggestionFor } from './suggestions.js'
import { pendingIntention, whenPhrase } from './checkinHistory.js'

test('every mood the wheel can give has its own game suggestion', () => {
  const labels = new Set(Object.keys(LABEL_TO_ID))
  for (let deg = 0; deg < 360; deg += 5) {
    labels.add(getCompositeLabel(Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)))
  }
  for (const e of EMOTIONS) labels.add(e.name)
  for (const l of labels) assert.ok(SUGGESTION_FOR[l], `no suggestion for "${l}"`)
})

test('a locked game is never suggested', () => {
  assert.equal(suggestionFor('Tense', { first_contact: false }).path, '/games/first-contact')
  assert.equal(suggestionFor('Tense', { first_contact: true }).path, '/games/ebb-flow')
  assert.equal(suggestionFor('Excited').path, '/games/pond-watch')
  const src = readFileSync(new URL('../data/games.js', import.meta.url), 'utf8')
  for (const s of Object.values(SUGGESTION_FOR)) {
    const gate = p => src.split(/slug:/).find(b => b.includes(`to: '${p}'`))?.match(/requires: '(\w+)'/)?.[1]
    assert.equal(gate(s.path), s.needs, `${s.path} gate`)
    if (s.instead) assert.equal(gate(s.instead.path), undefined, `${s.instead.path} must be open`)
  }
})

const today = '2026-12-24'

test('an intention is asked about once, on a later day', () => {
  const set = { local_date: '2026-12-22', intention: 'Go outside' }
  assert.equal(pendingIntention([set], today).text, 'Go outside')
  // answered at the next check-in, which set nothing new
  assert.equal(pendingIntention([{ local_date: '2026-12-23', prev_intention_outcome: 'did' }, set], today), null)
  // a later check-in the same day neither answered nor replaced it
  assert.equal(pendingIntention([{ local_date: '2026-12-22' }, set], today).text, 'Go outside')
})

test('nothing is asked about an intention set today or over two weeks ago', () => {
  assert.equal(pendingIntention([{ local_date: today, intention: 'x' }], today), null)
  assert.equal(pendingIntention([{ local_date: '2026-12-01', intention: 'x' }], today), null)
  assert.equal(pendingIntention([], today), null)
})

test('the day it was set is named', () => {
  assert.equal(whenPhrase('2026-12-23', today), 'yesterday')
  assert.equal(whenPhrase('2026-12-21', today), 'on Monday')
  assert.equal(whenPhrase('2026-12-10', today), 'on December 10')
})
